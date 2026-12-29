// npm run seed inserts a local demo account and sample problems for exploring charts.
// No collection is cleared. Existing records, including edited demo rows, are left alone.
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Problem from '../models/Problem.js';
import { dayKey, shiftDay } from '../utils/dates.js';

// Each tuple contains title, topic, difficulty, days since solve, and optional revision offset.
// null means unsolved. A revision with no offset is represented separately in the editor.
const samples = [
  ['Two Sum', 'Arrays', 'Easy', 27],
  ['Reverse Linked List', 'Linked List', 'Easy', 26],
  ['Binary Search', 'Binary Search', 'Easy', 25],
  ['Merge Sorted Arrays', 'Arrays', 'Easy', 22],
  ['Valid Parentheses', 'Stack and Queue', 'Easy', 21, -1],
  ['Missing Number', 'Arrays', 'Easy', 21],
  ['Best Time to Buy and Sell Stock', 'Arrays', 'Easy', 18],
  ['Linked List Cycle', 'Linked List', 'Easy', 16],
  ['Search in Rotated Sorted Array', 'Binary Search', 'Medium', 15, 2],
  ['Climbing Stairs', 'Dynamic Programming', 'Easy', 14],
  ['Longest Common Prefix', 'Strings', 'Easy', null],
  ['Implement Trie', 'Tries', 'Medium', 12],
  ['Merge k Sorted Lists', 'Heaps', 'Hard', null],
  ['Invert Binary Tree', 'Binary Trees', 'Easy', 10],
  ['Permutations', 'Recursion', 'Medium', 10, 0],
  ['Sliding Window Maximum', 'Sliding Window', 'Hard', null],
  ['Sort Colors', 'Sorting', 'Medium', 8],
  ['Coin Change', 'Dynamic Programming', 'Medium', 5],
  ['3Sum', 'Two Pointers', 'Medium', 4],
  ['Course Schedule', 'Graphs', 'Medium', 3],
  ['Trapping Rain Water', 'Two Pointers', 'Hard', 2],
  ['Number of Islands', 'Graphs', 'Medium', 2, 4],
  ['Median of Two Sorted Arrays', 'Binary Search', 'Hard', null],
  ['Maximum Subarray', 'Arrays', 'Medium', 1],
  ['Longest Substring Without Repeating Characters', 'Sliding Window', 'Medium', 0]
];

// Resolve only our marked demo user. Refuse to attach data to a regular account.
export async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is for local development only.');
  await Promise.all([User.init(), Problem.init()]);
  const email = 'demo@codetrack.test';
  let user = await User.findOne({ email }).select('+isDemo');
  if (user && !user.isDemo) throw new Error('Demo address belongs to a regular account. Nothing changed.');
  if (!user) {
    const password = await bcrypt.hash('DemoTrack!25', 12);
    user = await User.create({ name: 'Alex Morgan', email, password, isDemo: true });
  }
  const today = dayKey();
  let inserted = 0;
  for (const [index, sample] of samples.entries()) {
    const [title, topic, difficulty, daysAgo, revision] = sample;
    const date = shiftDay(today, -daysAgo);
    const solvedAt = daysAgo === null ? null : new Date(`${date}T00:00:00+05:30`);
    const revisionDate = revision === undefined ? null : shiftDay(today, revision);
    const seedKey = title.toLowerCase().replaceAll(' ', '-');
    const slugs = { 'Merge Sorted Arrays': 'merge-sorted-array', 'Implement Trie': 'implement-trie-prefix-tree' };
    const slug = slugs[title] ?? seedKey;
    const createdAt = new Date(Date.now() - (samples.length - index) * 86400000 * 1.25);
    const fields = {
      title, topic, difficulty, revisionDate, solvedAt, bookmarked: index % 5 === 0,
      solveHistory: solvedAt ? [solvedAt] : [], createdAt, updatedAt: solvedAt || createdAt,
      status: revisionDate ? 'Revision' : solvedAt ? 'Solved' : 'Unsolved',
      problemLink: `https://leetcode.com/problems/${slug}/`
    };
    // $setOnInsert preserves the user's modifications when the same seed key already exists.
    const result = await Problem.updateOne({ user: user._id, seedKey }, { $setOnInsert: fields },
      { upsert: true, timestamps: false, runValidators: true });
    inserted += result.upsertedCount;
  }
  console.log(`Added ${inserted} examples for ${email}. See README for demo login.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await connectDB();
    await seed();
  } finally {
    await mongoose.disconnect();
  }
}
