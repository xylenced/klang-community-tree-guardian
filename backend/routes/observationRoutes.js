const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });

// POST /api/trees/:id/observations
router.post('/', authenticateToken, async (req, res) => {
    const treeId = Number(req.params.id);
    const { observation_type, notes } = req.body;
    const validTypes = ['Tree Seen', 'Disease', 'Wildlife'];

    if (!Number.isInteger(treeId) || treeId <= 0) {
        return res.status(400).json({ error: 'Invalid tree ID.' });
    }
    if (!validTypes.includes(observation_type) || !notes) {
        return res.status(400).json({
            error: `observation_type must be one of [${validTypes.join(', ')}] and notes are required.`
        });
    }

    const { data: tree, error: treeErr } = await supabase
        .from('trees')
        .select('tree_id')
        .eq('tree_id', treeId)
        .single();

    if (treeErr || !tree) {
        return res.status(404).json({ error: 'Target tree does not exist.' });
    }

    const { data: createdObs, error: obsErr } = await supabase
        .from('observations')
        .insert({
            tree_id: treeId,
            contributor_id: req.user.user_id,
            observation_type,
            notes
        })
        .select()
        .single();

    if (obsErr) return res.status(500).json({ error: obsErr.message });

    await supabase.rpc('increment_loyalty_points', {
        target_user_id: req.user.user_id,
        points_delta: 10
    });

    return res.status(201).json({
        message: 'Observation recorded and +10 loyalty points awarded!',
        observation_id: createdObs.observation_id,
        tree_id: treeId,
        contributor: req.user.full_name,
        observation_type,
        notes
    });
});

module.exports = router;