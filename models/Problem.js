// Problem and dashboard controllers share this model. One document holds both current
// state and solve history so a single write can update them together.
import mongoose from 'mongoose';
import { topics, statuses, platforms, difficulties } from '../public/js/options.js';

// Build a reusable schema field with an empty string as the default for optional text.
function text(maxlength) {
  return { type: String, trim: true, maxlength, default: '' };
}

const link = { ...text(2048), match: /^(https?:\/\/\S+)?$/i };
const problemSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 150 },
  description: text(5000),
  topic: { type: String, enum: topics, required: true },
  subtopic: text(100),
  difficulty: { type: String, enum: difficulties, required: true },
  status: { type: String, enum: statuses, default: 'Unsolved' },
  platform: { type: String, enum: platforms, default: 'LeetCode' },
  problemLink: link,
  solutionLink: link,
  notes: text(10000),
  timeComplexity: text(100),
  spaceComplexity: text(100),
  bookmarked: { type: Boolean, default: false },
  // A calendar day has no time of day. ISO strings sort chronologically.
  revisionDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/, default: null },
  solvedAt: { type: Date, default: null },
  solveHistory: { type: [Date], default: [] },
  seedKey: { type: String, select: false }
}, { timestamps: true, optimisticConcurrency: true });

problemSchema.index({ user: 1, createdAt: -1 });
problemSchema.index({ user: 1, status: 1 });
problemSchema.index({ user: 1, revisionDate: 1 });
problemSchema.index({ user: 1, seedKey: 1 }, {
  unique: true, partialFilterExpression: { seedKey: { $exists: true } }
});

export default mongoose.model('Problem', problemSchema);
