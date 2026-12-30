-- ============================================================================
-- Klang Community Tree Guardian - Supabase BaaS Schema (Auth, RLS, Triggers, RPC)
-- ============================================================================

-- Clean slate for BaaS migration
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS trg_award_observation_points ON public.observations;
DROP TRIGGER IF EXISTS trg_set_tree_qr_payload ON public.trees;
DROP TABLE IF EXISTS public.photographs CASCADE;
DROP TABLE IF EXISTS public.observations CASCADE;
DROP TABLE IF EXISTS public.trees CASCADE;
DROP TABLE IF EXISTS public.faqs CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

-- 1. User Profiles (Linked 1:1 with Supabase Auth auth.users)
CREATE TABLE public.users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'Community' CHECK (role IN ('Administrator', 'Community')),
    loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Trees Table (Klang Survey Zones: Public Park vs. Wooded Area)
CREATE TABLE public.trees (
    tree_id BIGSERIAL PRIMARY KEY,
    species TEXT NOT NULL,
    probable_age INTEGER,
    survey_zone TEXT NOT NULL CHECK (survey_zone IN ('Public Park', 'Wooded Area')),
    location_description TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    size TEXT,
    planting_date DATE,
    planted_by TEXT,
    adoption_status TEXT NOT NULL DEFAULT 'Available' CHECK (adoption_status IN ('Available', 'Adopted')),
    adopted_by TEXT,
    notes TEXT,
    qr_code_payload TEXT UNIQUE,
    gbif_species_url TEXT,
    created_by UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Observations Table
CREATE TABLE public.observations (
    observation_id BIGSERIAL PRIMARY KEY,
    tree_id BIGINT NOT NULL REFERENCES public.trees(tree_id) ON DELETE CASCADE,
    contributor_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    observation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    observation_type TEXT NOT NULL CHECK (observation_type IN ('Tree Seen', 'Disease', 'Wildlife')),
    notes TEXT NOT NULL
);

-- 4. Photographs Table
CREATE TABLE public.photographs (
    photo_id BIGSERIAL PRIMARY KEY,
    tree_id BIGINT REFERENCES public.trees(tree_id) ON DELETE CASCADE,
    observation_id BIGINT REFERENCES public.observations(observation_id) ON DELETE CASCADE,
    image_reference TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_photo_parent CHECK (tree_id IS NOT NULL OR observation_id IS NOT NULL)
);

-- 5. FAQs Table
CREATE TABLE public.faqs (
    faq_id BIGSERIAL PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 1
);

-- ============================================================================
-- Triggers & Automation Functions
-- ============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_trees_updated_at
    BEFORE UPDATE ON public.trees
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create public.users profile on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (user_id, full_name, email, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(
            CASE
                WHEN NEW.raw_user_meta_data->>'role' IN ('Administrator', 'Community')
                THEN NEW.raw_user_meta_data->>'role'
                ELSE 'Community'
            END,
            'Community'
        )
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Auto-generate klangtree://tree/<id> QR payload on tree insert
CREATE OR REPLACE FUNCTION public.set_tree_qr_payload()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.qr_code_payload IS NULL THEN
        UPDATE public.trees
        SET qr_code_payload = 'klangtree://tree/' || NEW.tree_id
        WHERE tree_id = NEW.tree_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_set_tree_qr_payload
    AFTER INSERT ON public.trees
    FOR EACH ROW EXECUTE FUNCTION public.set_tree_qr_payload();

-- Auto-award +10 loyalty points when an observation is inserted
CREATE OR REPLACE FUNCTION public.award_observation_loyalty_points()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.users
    SET loyalty_points = loyalty_points + 10
    WHERE user_id = NEW.contributor_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_award_observation_points
    AFTER INSERT ON public.observations
    FOR EACH ROW EXECUTE FUNCTION public.award_observation_loyalty_points();

-- Prevent non-admin users from manually editing their own loyalty_points or role
CREATE OR REPLACE FUNCTION public.protect_user_privileged_columns()
RETURNS TRIGGER AS $$
BEGIN
    IF auth.role() IN ('anon', 'authenticated')
       AND NOT EXISTS (
           SELECT 1 FROM public.users
           WHERE user_id = auth.uid() AND role = 'Administrator'
       ) THEN
        NEW.loyalty_points := OLD.loyalty_points;
        NEW.role := OLD.role;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_protect_user_columns
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.protect_user_privileged_columns();

-- ============================================================================
-- RPC Function: Survey Zone Comparison (Public Park vs. Wooded Area)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_survey_comparison()
RETURNS TABLE (
    survey_zone TEXT,
    total_trees BIGINT,
    total_observations BIGINT,
    disease_reports BIGINT,
    wildlife_sightings BIGINT,
    tree_seen_reports BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        z.zone AS survey_zone,
        COUNT(DISTINCT t.tree_id) AS total_trees,
        COUNT(o.observation_id) AS total_observations,
        COUNT(o.observation_id) FILTER (WHERE o.observation_type = 'Disease') AS disease_reports,
        COUNT(o.observation_id) FILTER (WHERE o.observation_type = 'Wildlife') AS wildlife_sightings,
        COUNT(o.observation_id) FILTER (WHERE o.observation_type = 'Tree Seen') AS tree_seen_reports
    FROM (VALUES ('Public Park'), ('Wooded Area')) AS z(zone)
    LEFT JOIN public.trees t ON t.survey_zone = z.zone
    LEFT JOIN public.observations o ON o.tree_id = t.tree_id
    GROUP BY z.zone
    ORDER BY z.zone;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================================
-- Helper Function & Row-Level Security (RLS) Policies
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.users
        WHERE user_id = auth.uid() AND role = 'Administrator'
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photographs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;

-- USERS Policies
CREATE POLICY "Users can view own profile or public contributor names"
    ON public.users FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users can update own non-privileged profile fields"
    ON public.users FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- TREES Policies (Public read; Administrator insert/update/delete)
CREATE POLICY "Anyone can view trees"
    ON public.trees FOR SELECT
    USING (true);

CREATE POLICY "Administrators can insert trees"
    ON public.trees FOR INSERT
    WITH CHECK (public.is_admin());

CREATE POLICY "Administrators can update trees"
    ON public.trees FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "Administrators can delete trees"
    ON public.trees FOR DELETE
    USING (public.is_admin());

GRANT DELETE ON public.trees TO authenticated;

-- OBSERVATIONS Policies (Public read; authenticated insert as self)
CREATE POLICY "Anyone can view observations"
    ON public.observations FOR SELECT
    USING (true);

CREATE POLICY "Authenticated users can insert own observations"
    ON public.observations FOR INSERT
    WITH CHECK (auth.uid() = contributor_id);

-- PHOTOGRAPHS Policies (Public read; authenticated insert as self)
CREATE POLICY "Anyone can view photographs"
    ON public.photographs FOR SELECT
    USING (true);

CREATE POLICY "Authenticated users can insert own photographs"
    ON public.photographs FOR INSERT
    WITH CHECK (auth.uid() = uploaded_by);

-- FAQS Policies (Public read; Administrator write)
CREATE POLICY "Anyone can view FAQs"
    ON public.faqs FOR SELECT
    USING (true);

CREATE POLICY "Administrators can manage FAQs"
    ON public.faqs FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ============================================================================
-- Klang Seed Data (Trees & FAQs)
-- ============================================================================
INSERT INTO public.trees (
    species, probable_age, survey_zone, location_description,
    latitude, longitude, size, planting_date, planted_by,
    adoption_status, adopted_by, notes, gbif_species_url
) VALUES
(
    'Samanea saman (Rain Tree)', 35, 'Public Park',
    'Taman Rakyat Klang - Main Playing Field North Edge',
    3.0169, 101.4393, 'Height: 18m, Trunk Girth: 210cm', '1991-04-15',
    'Majlis Perbandaran Klang', 'Adopted', 'SMK Taman Klang Jaya Eco Club',
    'Healthy spreading canopy providing shade near jogging track.',
    'https://www.gbif.org/species/2979678'
),
(
    'Pterocarpus indicus (Angsana)', 28, 'Wooded Area',
    'Bukit Cerakah Forest Edge - Klang Trail Sector B',
    3.0954, 101.4821, 'Height: 22m, Trunk Girth: 185cm', '1998-08-20',
    'Jabatan Perhutanan Negeri Selangor', 'Available', NULL,
    'Located along shaded secondary forest trail; monitor for leaf wilt.',
    'https://www.gbif.org/species/2952169'
);

INSERT INTO public.faqs (question, answer, display_order) VALUES
('How do I scan a tree QR code during an event?', 'Open the QR tab in the mobile app and point your camera at the physical plaque attached to the tree trunk.', 1),
('How are loyalty points awarded?', 'Community members automatically earn 10 points for every observation submitted.', 2),
('What is the difference between Public Park and Wooded Area zones?', 'Public Park covers manicured municipal parks like Taman Rakyat Klang, while Wooded Area covers denser trail and forest-edge habitats.', 3);
