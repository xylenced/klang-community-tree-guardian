import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// 1. Auth
export async function registerUser({ full_name, email, password, role = 'Community' }) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name, role } }
  });
  if (error) throw error;
  return data;
}

export async function loginUser({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function getCurrentProfile() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw authError || new Error('Not authenticated');

  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('user_id', user.id)
    .single();
  if (error) throw error;
  return data;
}

// 2. Trees
export async function fetchTrees({ survey_zone, species } = {}) {
  let query = supabase.from('trees').select('*').order('tree_id', { ascending: true });
  if (survey_zone) query = query.eq('survey_zone', survey_zone);
  if (species) query = query.ilike('species', `%${species}%`);

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function fetchTreeDetail(treeId) {
  const { data, error } = await supabase
    .from('trees')
    .select(`
      *,
      observations (
        observation_id, tree_id, observation_date, observation_type, notes,
        users:contributor_id ( full_name )
      ),
      photographs (
        photo_id, tree_id, observation_id, image_reference, uploaded_by, uploaded_at
      )
    `)
    .eq('tree_id', treeId)
    .single();
  if (error) throw error;
  return data;
}

export async function createTree(treePayload) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('trees')
    .insert({ ...treePayload, created_by: user?.id })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateTree(treeId, updates) {
  const { data, error } = await supabase
    .from('trees')
    .update(updates)
    .eq('tree_id', treeId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// 3. Observations (+10 loyalty points awarded automatically via DB trigger)
export async function submitObservation({ tree_id, observation_type, notes }) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw authError || new Error('Not authenticated');

  const { data, error } = await supabase
    .from('observations')
    .insert({
      tree_id,
      contributor_id: user.id,
      observation_type,
      notes
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// 4. Stretch: Photo Upload, Survey Comparison RPC, FAQs
export async function uploadTreePhoto({ fileUri, fileName, mimeType = 'image/jpeg', tree_id = null, observation_id = null }) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw authError || new Error('Not authenticated');

  const response = await fetch(fileUri);
  const blob = await response.blob();
  const filePath = `submissions/${Date.now()}-${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from('tree-photos')
    .upload(filePath, blob, { contentType: mimeType });
  if (uploadError) throw uploadError;

  const { data: { publicUrl } } = supabase.storage
    .from('tree-photos')
    .getPublicUrl(filePath);

  const { data, error } = await supabase
    .from('photographs')
    .insert({
      tree_id,
      observation_id,
      image_reference: publicUrl,
      uploaded_by: user.id
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchSurveyComparison() {
  const { data, error } = await supabase.rpc('get_survey_comparison');
  if (error) throw error;
  return data;
}

export async function fetchFaqs() {
  const { data, error } = await supabase
    .from('faqs')
    .select('*')
    .order('display_order', { ascending: true });
  if (error) throw error;
  return data;
}
