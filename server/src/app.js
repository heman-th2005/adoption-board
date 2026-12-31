import express from 'express';
import mongoose from 'mongoose';

const app = express();
const mongoStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];

app.use(express.json());

app.get('/api/health', (req, res) => {
  const mongodb = mongoStates[mongoose.connection.readyState] ?? 'unknown';
  if (mongodb === 'connected') {
    return res.json({ status: 'ok', mongodb });
  }

  res.status(503).json({ status: 'unavailable', mongodb });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: { message: 'API route not found' } });
});

export default app;
