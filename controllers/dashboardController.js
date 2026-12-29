// dashboardRoutes calls these reports. Current status powers progress, while stored
// solve dates power activity even after a problem moves back into revision.
import Problem from '../models/Problem.js';
import { dayKey, streaks, zone } from '../utils/dates.js';

// Flatten each history into events and count them per Indian day, oldest first.
async function dailyCounts(user) {
  return Problem.aggregate([
    { $match: { user } },
    { $unwind: '$solveHistory' },
    { $group: {
      _id: { $dateToString: { date: '$solveHistory', format: '%Y-%m-%d', timezone: zone } },
      count: { $sum: 1 }
    } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, day: '$_id', count: 1 } }
  ]);
}

// Combine small grouped totals with historical streaks. Empty accounts keep zero defaults.
export async function stats(req, res) {
  const user = req.user._id;
  const [groups, days] = await Promise.all([
    Problem.aggregate([
      { $match: { user } },
      { $group: { _id: { status: '$status', difficulty: '$difficulty' }, count: { $sum: 1 } } }
    ]),
    dailyCounts(user)
  ]);
  const byStatus = { Solved: 0, Revision: 0, Unsolved: 0 };
  const byDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
  const solvedByDifficulty = { ...byDifficulty };
  for (const { _id, count } of groups) {
    byStatus[_id.status] += count;
    byDifficulty[_id.difficulty] += count;
    if (_id.status === 'Solved') solvedByDifficulty[_id.difficulty] += count;
  }
  const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  const completion = total ? Math.round(byStatus.Solved * 100 / total) : 0;
  res.json({ data: {
    total, byStatus, byDifficulty, solvedByDifficulty, completion,
    streak: streaks(days.map(item => item.day))
  } });
}

// Return sparse daily counts. The browser fills gaps with zeros for the chosen range.
export async function activity(req, res) {
  res.json({ data: { days: await dailyCounts(req.user._id), today: dayKey() } });
}

// Count all problems and conditionally count solved items per topic in MongoDB.
export async function topics(req, res) {
  const data = await Problem.aggregate([
    { $match: { user: req.user._id } },
    { $group: {
      _id: '$topic', total: { $sum: 1 },
      solved: { $sum: { $cond: [{ $eq: ['$status', 'Solved'] }, 1, 0] } }
    } },
    { $sort: { total: -1, _id: 1 } },
    { $project: { _id: 0, topic: '$_id', total: 1, solved: 1 } }
  ]);
  res.json({ data });
}

// A date can be scheduled independently of status. Also show undated Revision items.
export async function revisions(req, res) {
  const records = await Problem.find({
    user: req.user._id, $or: [{ revisionDate: { $ne: null } }, { status: 'Revision' }]
  }).select('title topic difficulty revisionDate status').sort({ revisionDate: 1, title: 1 }).lean();
  const today = dayKey();
  const data = { overdue: [], today: [], upcoming: [], unscheduled: [] };
  for (const problem of records) {
    const date = problem.revisionDate;
    if (!date) data.unscheduled.push(problem);
    else if (date < today) data.overdue.push(problem);
    else if (date === today) data.today.push(problem);
    else data.upcoming.push(problem);
  }
  res.json({ data });
}
