// problemRoutes calls these handlers to list and modify only the caller's problems.
import Problem from '../models/Problem.js';
import { difficulties } from '../public/js/options.js';
import { dayKey } from '../utils/dates.js';

// Build a MongoDB filter from validated strings. Escape metacharacters for literal search.
function makeFilter(user, query) {
  const filter = { user };
  for (const key of ['topic', 'difficulty', 'platform', 'status']) {
    if (query[key]) filter[key] = query[key];
  }
  if (query.bookmarked !== undefined) filter.bookmarked = query.bookmarked === 'true';
  if (query.search) {
    const literal = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.title = { $regex: literal, $options: 'i' };
  }
  return filter;
}

// Return one page and the matching total. A numeric rank gives Easy → Medium → Hard.
export async function listProblems(req, res) {
  const filter = makeFilter(req.user._id, req.query);
  const { sort = 'newest' } = req.query;
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 10);
  const direction = sort === 'oldest' ? 1 : -1;
  const order = { createdAt: direction, _id: direction };
  const pipeline = [{ $match: filter }];
  if (sort === 'difficulty') {
    pipeline.push({ $set: { rank: { $indexOfArray: [difficulties, '$difficulty'] } } });
  }
  pipeline.push(
    { $sort: sort === 'difficulty' ? { rank: 1, ...order } : order },
    { $skip: (page - 1) * limit },
    { $limit: limit },
    { $project: { rank: 0, seedKey: 0, __v: 0, solveHistory: 0 } }
  );
  const [data, total] = await Promise.all([Problem.aggregate(pipeline), Problem.countDocuments(filter)]);
  res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

// Resolve :id and ownership together. A missing or private problem yields the same 404.
export async function loadProblem(req, res, next) {
  req.problem = await Problem.findOne({ _id: req.params.id, user: req.user._id });
  if (!req.problem) return res.status(404).json({ error: 'Problem not found.' });
  next();
}

// Return the document loaded by the router, including notes and solve history.
export function getProblem(req, res) {
  res.json({ data: req.problem });
}

// Apply validated edits. Only a transition into Solved records an instant.
// Repeat solves on one Indian calendar day count once for this problem.
function applyChanges(problem, fields) {
  const becameSolved = fields.status === 'Solved' && problem.status !== 'Solved';
  problem.set(fields);
  if (becameSolved) {
    const now = new Date();
    problem.solvedAt = now;
    const last = problem.solveHistory.at(-1);
    if (!last || dayKey(last) !== dayKey(now)) problem.solveHistory.push(now);
  }
}

// Construct a new document with the authenticated owner and return the saved record.
export async function createProblem(req, res) {
  const problem = new Problem({ user: req.user._id });
  applyChanges(problem, req.body);
  await problem.save();
  res.status(201).json({ data: problem });
}

// Save only the validated changes. Mongoose checks the version and runs schema rules.
export async function updateProblem(req, res) {
  applyChanges(req.problem, req.body);
  await req.problem.save();
  res.json({ data: req.problem });
}

// Delete the already authorized document and keep a consistent JSON envelope.
export async function deleteProblem(req, res) {
  await req.problem.deleteOne();
  res.json({ data: null });
}
