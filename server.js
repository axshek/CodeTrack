// Entry point for npm start and dev. Tests import app to run the same Express stack
// on a temporary port with their own database instead of starting the normal listener.
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { connectDB } from './config/db.js';
import { protectWrites } from './middleware/authMiddleware.js';
import { notFound, handleError } from './middleware/errorMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import problemRoutes from './routes/problemRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

export const app = express();
const production = process.env.NODE_ENV === 'production';
app.use(helmet({
  contentSecurityPolicy: { directives: {
    'script-src': ["'self'"], 'upgrade-insecure-requests': production ? [] : null
  } },
  strictTransportSecurity: production
}));

// Only publish selected assets from npm. Secrets and backend files stay private.
const assets = {
  'lucide.js': 'lucide/dist/umd/lucide.min.js',
  'chart.js': 'chart.js/dist/chart.umd.min.js',
  'inter.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'
};
for (const [name, path] of Object.entries(assets)) {
  app.get(`/vendor/${name}`, (req, res) => res.sendFile(`node_modules/${path}`, { root: import.meta.dirname }));
}
app.use(cookieParser());
// Skip the private shell for visitors without a session. API authorization is independent.
app.get(['/', '/index.html'], (req, res, next) => {
  if (!req.cookies.session) return res.redirect('/login.html');
  next();
});
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
app.use('/api', protectWrites, express.json({ limit: '96kb' }));
app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ data: { ready } });
});
app.use('/api/auth', authRoutes);
app.use('/api/problems', problemRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use(notFound);
app.use(handleError);

// Only the CLI entry point opens the development database and starts listening.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('Set a random JWT_SECRET in .env (at least 32 characters).');
  }
  const port = Number(process.env.PORT || 3000);
  try {
    await connectDB();
    await Promise.all(mongoose.modelNames().map(name => mongoose.model(name).init()));
    app.listen(port, () => console.log(`CodeTrack running at http://localhost:${port}`));
  } catch (error) {
    console.error('Database startup failed. Check MongoDB and MONGO_URI.', error.name, error.code);
    process.exit(1);
  }
}
