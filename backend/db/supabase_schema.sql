-- Enable Row Level Security on all public tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photographs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;

-- Restrict direct anon/authenticated PostgREST access to the users table
-- (Backend uses SUPABASE_SERVICE_ROLE_KEY and serves safe profiles via /api/auth/*)
DROP POLICY IF EXISTS "Deny direct anon access to users" ON public.users;
CREATE POLICY "Deny direct anon access to users"
ON public.users
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

-- Allow public read access on trees, observations, photographs, and faqs if needed
DROP POLICY IF EXISTS "Public read trees" ON public.trees;
CREATE POLICY "Public read trees"
ON public.trees
FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public read observations" ON public.observations;
CREATE POLICY "Public read observations"
ON public.observations
FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public read photographs" ON public.photographs;
CREATE POLICY "Public read photographs"
ON public.photographs
FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public read faqs" ON public.faqs;
CREATE POLICY "Public read faqs"
ON public.faqs
FOR SELECT
TO anon, authenticated
USING (true);

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. USERS TABLE (Administrator and General Community roles + Loyalty Points)
CREATE TABLE IF NOT EXISTS public.users (
    user_id BIGSERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('Administrator', 'Community')) DEFAULT 'Community',
    loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TREES TABLE (Required fields + map coordinates + QR payload + optional GBIF link)
CREATE TABLE IF NOT EXISTS public.trees (
    tree_id BIGSERIAL PRIMARY KEY,
    species TEXT NOT NULL,
    probable_age INTEGER CHECK (probable_age IS NULL OR probable_age >= 0),
    survey_zone TEXT NOT NULL CHECK (survey_zone IN ('Public Park', 'Wooded Area')),
    location_description TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    size TEXT,
    planting_date DATE,
    planted_by TEXT,
    adoption_status TEXT NOT NULL CHECK (adoption_status IN ('Available', 'Adopted')) DEFAULT 'Available',
    adopted_by TEXT,
    notes TEXT,
    qr_code_payload TEXT,
    gbif_species_url TEXT,
    created_by BIGINT REFERENCES public.users(user_id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. OBSERVATIONS TABLE ("Tree Seen", "Disease", "Wildlife")
CREATE TABLE IF NOT EXISTS public.observations (
    observation_id BIGSERIAL PRIMARY KEY,
    tree_id BIGINT NOT NULL REFERENCES public.trees(tree_id) ON DELETE CASCADE,
    contributor_id BIGINT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    observation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    observation_type TEXT NOT NULL CHECK (observation_type IN ('Tree Seen', 'Disease', 'Wildlife')),
    notes TEXT NOT NULL
);

-- 4. PHOTOGRAPHS TABLE (Optional stretch goal: linked to tree or observation)
CREATE TABLE IF NOT EXISTS public.photographs (
    photo_id BIGSERIAL PRIMARY KEY,
    tree_id BIGINT REFERENCES public.trees(tree_id) ON DELETE CASCADE,
    observation_id BIGINT REFERENCES public.observations(observation_id) ON DELETE CASCADE,
    image_reference TEXT NOT NULL,
    uploaded_by BIGINT REFERENCES public.users(user_id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. FAQ HUB TABLE (Optional stretch goal)
CREATE TABLE IF NOT EXISTS public.faqs (
    faq_id BIGSERIAL PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL
);

-- Auto-update updated_at on trees modifications
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_trees_updated_at ON public.trees;
CREATE TRIGGER trg_trees_updated_at
BEFORE UPDATE ON public.trees
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- Atomic RPC helper to increment loyalty points cleanly in PostgreSQL
CREATE OR REPLACE FUNCTION public.increment_loyalty_points(target_user_id BIGINT, points_delta INTEGER)
RETURNS VOID AS $$
BEGIN
    UPDATE public.users
    SET loyalty_points = GREATEST(0, loyalty_points + points_delta)
    WHERE user_id = target_user_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- SEED DATA FOR KLANG SCENARIO
-- Default Password for both seeded users below is: password123
-- ============================================================================
INSERT INTO public.users (user_id, full_name, email, password_hash, role, loyalty_points)
VALUES
    (1, 'Klang Park Admin', 'admin@klangtrees.my', crypt('password123', gen_salt('bf')), 'Administrator', 50),
    (2, 'Aina Volunteer', 'aina@community.my', crypt('password123', gen_salt('bf')), 'Community', 20)
ON CONFLICT (email) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM public.users), 1), true);

INSERT INTO public.trees (
    tree_id, species, probable_age, survey_zone, location_description,
    latitude, longitude, size, planting_date, planted_by,
    adoption_status, adopted_by, notes, qr_code_payload, gbif_species_url, created_by
)
VALUES
    (
        1, 'Samanea saman (Rain Tree)', 35, 'Public Park',
        'Taman Rakyat Klang - Main Playing Field North Edge',
        3.0169, 101.4393, 'Height: 18m, Trunk Girth: 210cm', '1991-04-15',
        'Majlis Perbandaran Klang', 'Adopted', 'SMK Taman Klang Jaya Eco Club',
        'Healthy spreading canopy providing shade near jogging track.',
        'klangtree://tree/1', 'https://www.gbif.org/species/2979678', 1
    ),
    (
        2, 'Pterocarpus indicus (Angsana)', 12, 'Wooded Area',
        'Teluk Gong Permitted Mangrove & Coastal Woods Trailhead',
        2.9785, 101.3912, 'Height: 11m, Trunk Girth: 95cm', '2014-08-31',
        'Klang Community Volunteers', 'Available', NULL,
        'Located near eastern access path; monitor lower bark after monsoon rains.',
        'klangtree://tree/2', 'https://www.gbif.org/species/5349354', 1
    )
ON CONFLICT (tree_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.trees', 'tree_id'), COALESCE((SELECT MAX(tree_id) FROM public.trees), 1), true);

INSERT INTO public.observations (observation_id, tree_id, contributor_id, observation_type, notes)
VALUES
    (1, 1, 2, 'Wildlife', 'Spotted a pair of Collared Kingfishers nesting in the upper eastern branch.'),
    (2, 2, 2, 'Disease', 'Noticed minor white fungal patches on the lower north-facing bark.')
ON CONFLICT (observation_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.observations', 'observation_id'), COALESCE((SELECT MAX(observation_id) FROM public.observations), 1), true);

INSERT INTO public.faqs (faq_id, question, answer)
VALUES
    (1, 'How do I scan a tree QR code during an event?', 'Open the QR tab in the mobile app and point your camera at the physical plaque attached to the tree trunk.'),
    (2, 'How are loyalty points awarded?', 'Community members earn 10 points for every verified observation.')
ON CONFLICT (faq_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.faqs', 'faq_id'), COALESCE((SELECT MAX(faq_id) FROM public.faqs), 1), true);