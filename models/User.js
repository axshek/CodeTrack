// Auth controllers and middleware use this model to identify accounts without returning hashes.
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  password: { type: String, required: true, select: false },
  isDemo: { type: Boolean, default: false, select: false }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
