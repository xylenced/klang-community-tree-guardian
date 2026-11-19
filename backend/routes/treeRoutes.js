const express = require('express');
const QRCode = require('qrcode');
const { supabase } = require('../config/supabase');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/trees
router.get('/', async (req, res) => {
    const { survey_zone, species } = req.query;
    let query = supabase.from('trees').select('*').order('tree_id', { ascending: true });

    if (survey_zone) {
        query = query.eq('survey_zone', survey_zone);
    }
    if (species) {
        query = query.ilike('species', `%${species}%`);
    }

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
});

// GET /api/trees/:id
router.get('/:id', async (req, res) => {
    const treeId = Number(req.params.id);
    if (!Number.isInteger(treeId) || treeId <= 0) {
        return res.status(400).json({ error: 'Invalid tree ID.' });
    }

    const { data: tree, error: treeErr } = await supabase
        .from('trees')
        .select('*')
        .eq('tree_id', treeId)
        .single();

    if (treeErr || !tree) {
        return res.status(404).json({ error: 'Tree record not found.' });
    }

    const { data: observations, error: obsErr } = await supabase
        .from('observations')
        .select(`
            observation_id,
            tree_id,
            observation_date,
            observation_type,
            notes,
            users!observations_contributor_id_fkey (full_name)
        `)
        .eq('tree_id', treeId)
        .order('observation_date', { ascending: false });

    if (obsErr) return res.status(500).json({ error: obsErr.message });

    const { data: photographs, error: photoErr } = await supabase
        .from('photographs')
        .select('*')
        .eq('tree_id', treeId)
        .order('uploaded_at', { ascending: false });

    if (photoErr) return res.status(500).json({ error: photoErr.message });

    const payload = tree.qr_code_payload || `klangtree://tree/${tree.tree_id}`;
    const qrDataUrl = await QRCode.toDataURL(payload);

    const formattedObservations = (observations || []).map((obs) => ({
        observation_id: obs.observation_id,
        tree_id: obs.tree_id,
        observation_date: obs.observation_date,
        observation_type: obs.observation_type,
        notes: obs.notes,
        contributor_name: obs.users ? obs.users.full_name : 'Community Member'
    }));

    return res.json({
        ...tree,
        qr_code_payload: payload,
        qr_code_image: qrDataUrl,
        observations: formattedObservations,
        photographs: photographs || []
    });
});

// POST /api/trees (Administrator Only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
    const {
        species, probable_age, survey_zone, location_description,
        latitude, longitude, size, planting_date, planted_by,
        adoption_status, adopted_by, notes, gbif_species_url
    } = req.body;

    if (!species || !survey_zone || !location_description || latitude === undefined || longitude === undefined) {
        return res.status(400).json({
            error: 'species, survey_zone, location_description, latitude, and longitude are required.'
        });
    }

    const { data: inserted, error: insertErr } = await supabase
        .from('trees')
        .insert({
            species,
            probable_age: probable_age ?? null,
            survey_zone,
            location_description,
            latitude: Number(latitude),
            longitude: Number(longitude),
            size: size ?? null,
            planting_date: planting_date ?? null,
            planted_by: planted_by ?? null,
            adoption_status: adoption_status || 'Available',
            adopted_by: adopted_by ?? null,
            notes: notes ?? null,
            gbif_species_url: gbif_species_url ?? null,
            created_by: req.user.user_id
        })
        .select()
        .single();

    if (insertErr) return res.status(500).json({ error: insertErr.message });

    const qrPayload = `klangtree://tree/${inserted.tree_id}`;
    const { data: updatedTree, error: qrErr } = await supabase
        .from('trees')
        .update({ qr_code_payload: qrPayload })
        .eq('tree_id', inserted.tree_id)
        .select()
        .single();

    if (qrErr) return res.status(500).json({ error: qrErr.message });

    return res.status(201).json({
        message: 'Tree record created successfully',
        tree_id: updatedTree.tree_id,
        qr_code_payload: qrPayload,
        tree: updatedTree
    });
});

// PUT /api/trees/:id (Administrator Only)
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
    const treeId = Number(req.params.id);
    if (!Number.isInteger(treeId) || treeId <= 0) {
        return res.status(400).json({ error: 'Invalid tree ID.' });
    }

    const allowedFields = [
        'species', 'probable_age', 'survey_zone', 'location_description',
        'latitude', 'longitude', 'size', 'planting_date', 'planted_by',
        'adoption_status', 'adopted_by', 'notes', 'gbif_species_url'
    ];

    const updates = {};
    for (const key of allowedFields) {
        if (req.body[key] !== undefined) {
            updates[key] = req.body[key];
        }
    }

    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No valid fields provided for update.' });
    }

    const { data: updated, error } = await supabase
        .from('trees')
        .update(updates)
        .eq('tree_id', treeId)
        .select()
        .single();

    if (error) {
        if (error.code === 'PGRST116') {
            return res.status(404).json({ error: 'Tree record not found.' });
        }
        return res.status(500).json({ error: error.message });
    }

    return res.json({
        message: 'Tree record updated successfully',
        tree_id: treeId,
        tree: updated
    });
});

module.exports = router;