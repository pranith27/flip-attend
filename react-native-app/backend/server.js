import cors from 'cors';
import express from 'express';

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'flip-attend-backend' });
});

// Placeholder sync endpoint if you want to move from local storage
// to server persistence later.
app.post('/attendance/sync', (req, res) => {
  const { users, records } = req.body || {};
  res.json({
    ok: true,
    usersCount: Array.isArray(users) ? users.length : 0,
    recordsCount: Array.isArray(records) ? records.length : 0,
    timestamp: new Date().toISOString(),
  });
});

app.listen(port, () => {
  console.log(`FlipAttend backend running on http://localhost:${port}`);
});
