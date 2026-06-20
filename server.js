import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(join(__dirname, 'public')));

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/notes', (req, res) => {
  // Placeholder - would connect to database
  res.json({ notes: [] });
});

app.post('/api/notes', (req, res) => {
  const { title, content, tags } = req.body;
  const note = {
    id: Date.now().toString(),
    title,
    content,
    tags,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  res.json(note);
});

app.put('/api/notes/:id', (req, res) => {
  const { id } = req.params;
  const { title, content, tags } = req.body;
  res.json({
    id,
    title,
    content,
    tags,
    updatedAt: new Date()
  });
});

app.delete('/api/notes/:id', (req, res) => {
  const { id } = req.params;
  res.json({ success: true, deleted: id });
});

// Serve static files
app.get('/', (req, res) => {
  res.sendFile(join(__dirname, 'public', 'index.html'));
});

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// 404 handler
app.use((req, res) => {
  res.sendFile(join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 StillSpace server running on http://localhost:${PORT}`);
  console.log(`📝 Open http://localhost:${PORT} in your browser`);
});
