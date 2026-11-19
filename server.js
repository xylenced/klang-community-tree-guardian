require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const treeRoutes = require('./routes/treeRoutes');
const observationRoutes = require('./routes/observationRoutes');
const stretchRoutes = require('./routes/stretchRoutes');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Mount modular routes
app.use('/api/auth', authRoutes);
app.use('/api/trees', treeRoutes);
app.use('/api/trees/:id/observations', observationRoutes);
app.use('/api', stretchRoutes);

app.listen(PORT, () => {
    console.log(`Klang Community Tree Guardian Supabase API running on http://localhost:${PORT}`);
});