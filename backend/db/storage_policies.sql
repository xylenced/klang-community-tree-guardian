-- ============================================================================
-- Klang Community Tree Guardian - Supabase Storage Bucket & RLS Policies
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'tree-photos',
    'tree-photos',
    true,
    5242880, -- 5 MB mobile upload limit
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access to tree-photos
CREATE POLICY "Public read access for tree-photos"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'tree-photos');

-- Authenticated users can upload images to tree-photos
CREATE POLICY "Authenticated users can upload tree-photos"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'tree-photos'
        AND auth.role() = 'authenticated'
    );
