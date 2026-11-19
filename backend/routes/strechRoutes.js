const express = require('express');
const path = require('path');
const { supabase, STORAGE_BUCKET } = require('../config/supabase');
const { authenticateToken } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// POST /api/photographs
router.post('/photographs', authenticateToken, upload.single('photo'), async (req, res) => {
    const { tree_id, observation_id } = req.body;
    if (!req.file) {
        return res.status(400).json({ error: 'Photograph file is required.' });
    }
    if (!tree_id && !observation_id) {
        return res.status(400).json({ error: 'Must specify tree_id or observation_id.' });
    }

    const ext = path.extname(req.file.originalname) || '.jpg';
    const filePath = `submissions/${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

    const { error: uploadErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, req.file.buffer, {
            contentType: req.file.mimetype,
            upsert: false
        });

    if (uploadErr) {
        return res.status(500).json({ error: `Storage upload failed: ${uploadErr.message}` });
    }

    const { data: publicUrlData } = supabase.storage
        .from(STORAGE_BUCKET)
        .getPublicUrl(filePath);

    const { data: photoRow, error: dbErr } = await supabase
        .from('photographs')
        .insert({
            tree_id: tree_id ? Number(tree_id) : null,
            observation_id: observation_id ? Number(observation_id) : null,
            image_reference: publicUrlData.publicUrl,
            uploaded_by: req.user.user_id
        })
        .select()
        .single();

    if (dbErr) return res.status(500).json({ error: dbErr.message });

    return res.status(201).json({
        message: 'Photograph uploaded to Supabase Storage',
        photo_id: photoRow.photo_id,
        image_reference: photoRow.image_reference
    });
});

// GET /api/stats/survey-comparison
router.get('/stats/survey-comparison', async (req, res) => {
    const { data: trees, error: treesErr } = await supabase
        .from('trees')
        .select('tree_id, survey_zone');

    if (treesErr) return res.status(500).json({ error: treesErr.message });

    const { data: observations, error: obsErr } = await supabase
        .from('observations')
        .select('tree_id, observation_type');

    if (obsErr) return res.status(500).json({ error: obsErr.message });

    const treeZoneMap = new Map();
    const zones = ['Public Park', 'Wooded Area'];
    const summary = new Map(
        zones.map((zone) => [
            zone,
            {
                survey_zone: zone,
                total_trees: 0,
                total_observations: 0,
                disease_reports: 0,
                wildlife_sightings: 0,
                tree_seen_reports: 0
            }
        ])
    );

    for (const t of trees || []) {
        treeZoneMap.set(t.tree_id, t.survey_zone);
        if (summary.has(t.survey_zone)) {
            summary.get(t.survey_zone).total_trees += 1;
        }
    }

    for (const o of observations || []) {
        const zone = treeZoneMap.get(o.tree_id);
        if (zone && summary.has(zone)) {
            const entry = summary.get(zone);
            entry.total_observations += 1;
            if (o.observation_type === 'Disease') entry.disease_reports += 1;
            if (o.observation_type === 'Wildlife') entry.wildlife_sightings += 1;
            if (o.observation_type === 'Tree Seen') entry.tree_seen_reports += 1;
        }
    }

    return res.json(Array.from(summary.values()));
});

// GET /api/faqs
router.get('/faqs', async (req, res) => {
    const { data, error } = await supabase
        .from('faqs')
        .select('*')
        .order('faq_id', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
});

module.exports = router;