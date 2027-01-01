import cookieParser from 'cookie-parser';
import auth from './routes/auth.js';
import claims from './routes/claims.js';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import projects, { myProjects } from './routes/projects.js';

const app = express();
const mongoStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];

app.disable('x-powered-by');
app.use(helmet());
app.use(cookieParser());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.use(express.json());
app.use('/api/auth', auth);

app.get('/api/health', (req, res) => {
  const mongodb = mongoStates[mongoose.connection.readyState] ?? 'unknown';
  if (mongodb === 'connected') {
    return res.json({ status: 'ok', mongodb });
  }

  res.status(503).json({ status: 'unavailable', mongodb });
});

app.get('/api/me/projects', myProjects);
app.use('/api/projects', projects);
app.use('/api', claims);

app.use('/api', (req, res) => {
  res.status(404).json({ error: { message: 'API route not found', fields: {} } });
});

app.use('/api', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  const message = status === 413 ? 'Request body too large.'
    : status === 500 ? 'Unable to process the request.'
    : 'Invalid request. Check the JSON body and URL.';
  res.status(status).json({ error: { message, fields: {} } });
});

export default app;
