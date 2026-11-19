const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { supabase } = require('../config/supabase');
const { authenticateToken, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { full_name, email, password, role } = req.body;
        if (!full_name || !email || !password) {
            return res.status(400).json({ error: 'Full name, email, and password are required.' });
        }

        const assignedRole = role === 'Administrator' ? 'Administrator' : 'Community';
        const normalizedEmail = email.trim().toLowerCase();
        const password_hash = await bcrypt.hash(password, 10);

        const { data: createdUser, error } = await supabase
            .from('users')
            .insert({
                full_name: full_name.trim(),
                email: normalizedEmail,
                password_hash,
                role: assignedRole
            })
            .select('user_id, full_name, email, role, loyalty_points, created_at')
            .single();

        if (error) {
            if (error.code === '23505') {
                return res.status(409).json({ error: 'Email is already registered.' });
            }
            return res.status(500).json({ error: error.message });
        }

        const token = jwt.sign(
            { user_id: createdUser.user_id, full_name: createdUser.full_name, role: createdUser.role },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        return res.status(201).json({
            message: 'Account created successfully',
            user: createdUser,
            token
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', normalizedEmail)
            .single();

        if (error || !user) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const token = jwt.sign(
            { user_id: user.user_id, full_name: user.full_name, role: user.role },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        return res.json({
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                role: user.role,
                loyalty_points: user.loyalty_points
            },
            token
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
    const { data: user, error } = await supabase
        .from('users')
        .select('user_id, full_name, email, role, loyalty_points, created_at')
        .eq('user_id', req.user.user_id)
        .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.json(user);
});

module.exports = router;