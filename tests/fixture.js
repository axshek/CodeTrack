// API and browser suites use a real Express listener and a fresh, disposable MongoDB database.
import { randomUUID, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';

// Generate our own database name. Never drop the database selected in the normal .env.
export async function startFixture() {
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  process.env.NODE_ENV = 'test';
  delete process.env.APP_ORIGIN;
  const { app } = await import('../server.js');
  const dbName = 'codetrack_test_' + randomUUID().replaceAll('-', '');
  await connectDB({ dbName });
  await Promise.all(mongoose.modelNames().map(name => mongoose.model(name).init()));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      server.close();
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  };
}
