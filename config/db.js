// server.js, seed and tests share this connection so models use the selected database.
import mongoose from 'mongoose';

// Wait for MongoDB before listening. Tests supply a unique database name via options.
export async function connectDB(options = {}) {
  const uri = options.dbName ? process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/' : process.env.MONGO_URI;
  if (!uri) throw new Error('Set MONGO_URI in .env');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, ...options });
}
