// npm test exercises the Express API through HTTP and checks persistence in isolated MongoDB.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { readFile } from 'node:fs/promises';
import { startFixture } from './fixture.js';
import User from '../models/User.js';
import Problem from '../models/Problem.js';
import { dayKey, shiftDay, streaks } from '../utils/dates.js';

let fixture;
before(async () => { fixture = await startFixture(); });
after(async () => { await fixture?.close(); });

const account = { name: 'Ada', email: 'ada@example.com', password: 'test-Password1' };
const example = { title: 'Two Sum', topic: 'Arrays', difficulty: 'Easy' };

// Simulate one browser cookie jar. Check the expected HTTP status on every request.
function client() {
  let cookie = '';
  return async (path, method = 'GET', body, status = 200, headers = {}) => {
    const response = await fetch(fixture.url + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-CodeTrack': '1', cookie, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, status, `${method} ${path} ${result.error || ''}`);
    if (status >= 400) assert.ok(result.error);
    const session = response.headers.get('set-cookie');
    if (session) {
      assert.match(session, /HttpOnly/);
      assert.match(session, /SameSite=Strict/i);
      cookie = session.split(';')[0];
    }
    return result;
  };
}

const alice = client();
const bob = client();
const guest = client();

test('health, protected endpoints, tampered and expired sessions', async () => {
  assert.ok((await guest('health')).data.ready);
  for (const path of ['auth/profile', 'problems', 'dashboard/stats', 'dashboard/revisions', 'dashboard/topics', 'dashboard/activity']) {
    await guest(path, 'GET', undefined, 401);
  }
  await guest('problems', 'POST', example, 401);
  const expired = jwt.sign({ sub: 'expired' }, process.env.JWT_SECRET, { expiresIn: -10 });
  for (const token of ['invalid', expired]) {
    await guest('auth/profile', 'GET', undefined, 401, { cookie: 'session=' + token });
  }
});

test('CSRF header, foreign origin, malformed JSON and missing route', async () => {
  await guest('auth/register', 'POST', account, 403, { 'X-CodeTrack': '' });
  await guest('auth/login', 'POST', account, 403, { Origin: 'https://example.com' });
  await guest('auth/register', 'POST', '{', 400);
  await guest('unknown', 'GET', undefined, 404);
});

test('registration hashes passwords and rejects duplicates and invalid data', async () => {
  await alice('auth/register', 'POST', { ...account, password: 'tiny' }, 400);
  await alice('auth/register', 'POST', { ...account, email: 'invalid' }, 400);
  const { data } = await alice('auth/register', 'POST', account, 201);
  assert.equal(data.password, undefined);
  const saved = await User.findById(data._id).select('+password');
  assert.match(saved.password, /^\$2/);
  await alice('auth/register', 'POST', { ...account, email: account.email.toUpperCase() }, 409);
});

test('logout, invalid credentials, login and private profile', async () => {
  await alice('auth/logout', 'POST');
  await alice('auth/profile', 'GET', undefined, 401);
  await alice('auth/login', 'POST', { ...account, password: 'wrong-password' }, 401);
  await alice('auth/login', 'POST', account);
  const { data } = await alice('auth/profile');
  assert.equal(data.email, account.email);
  assert.equal(data.password, undefined);
});

test('empty dashboard, invalid fields, unsafe links and server-owned properties', async () => {
  assert.equal((await alice('dashboard/stats')).data.completion, 0);
  assert.deepEqual((await alice('dashboard/activity')).data.days, []);
  for (const fields of [{ title: ' ' }, { title: 2 }, { difficulty: 'Extreme' }, { status: 'Done' },
    { revisionDate: '2025-02-30' }, { user: 'other' }, { solveHistory: [] }, { problemLink: 'javascript:alert(1)' }]) {
    await alice('problems', 'POST', { ...example, ...fields }, 400);
  }
  for (const path of ['problems?limit=200', 'problems?page=-1', 'problems?topic=x', 'problems?sort=no', 'problems/bad']) {
    await alice(path, 'GET', undefined, 400);
  }
});

test('create, read, update, cross-user isolation and deletion', async () => {
  const { data } = await alice('problems', 'POST', example, 201);
  const path = 'problems/' + data._id;
  assert.equal((await alice(path)).data.status, 'Unsolved');
  await alice(path, 'PATCH', {}, 400);
  await alice(path, 'PATCH', { user: data.user }, 400);
  const update = await alice(path, 'PATCH', { notes: 'Hash map', status: 'Solved' });
  assert.ok(update.data.solvedAt);
  assert.equal((await alice(path)).data.notes, 'Hash map');
  await bob('auth/register', 'POST', { ...account, email: 'bob@example.com' }, 201);
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    await bob(path, method, method === 'PATCH' ? { title: 'Edited' } : undefined, 404);
  }
  assert.equal((await bob('problems')).pagination.total, 0);
  assert.equal((await bob('dashboard/stats')).data.total, 0);
  assert.deepEqual((await bob('dashboard/topics')).data, []);
  await alice(path, 'DELETE');
  await alice(path, 'GET', undefined, 404);
});

test('combined filters, literal title search, all sorts and pagination', async () => {
  await alice('problems', 'POST', { ...example, status: 'Solved', bookmarked: true }, 201);
  await alice('problems', 'POST', { ...example, title: 'Path [1]', topic: 'Graphs', difficulty: 'Hard' }, 201);
  await alice('problems', 'POST', { ...example, title: 'Three Sum', difficulty: 'Medium' }, 201);
  const result = await alice('problems?search=tWo&topic=Arrays&difficulty=Easy&status=Solved&platform=LeetCode&bookmarked=true');
  assert.equal(result.pagination.total, 1);
  assert.equal((await alice('problems?search=%5B')).data.length, 1);
  assert.equal((await alice('problems?sort=oldest')).data[0].title, 'Two Sum');
  assert.equal((await alice('problems')).data[0].title, 'Three Sum');
  const page = await alice('problems?limit=1&page=2&sort=difficulty');
  assert.equal(page.data[0].difficulty, 'Medium');
  assert.equal(page.pagination.pages, 3);
});

test('stats, topic progress, revision buckets and retained daily activity', async () => {
  const { data } = await alice('dashboard/stats');
  assert.equal(data.total, 3);
  assert.equal(data.solvedByDifficulty.Easy, 1);
  assert.equal(data.completion, 33);
  assert.equal(data.streak.current, 1);
  assert.deepEqual((await alice('dashboard/topics')).data[0], { total: 2, solved: 1, topic: 'Arrays' });
  const problems = (await alice('problems?sort=oldest')).data;
  for (const [index, p] of problems.entries()) {
    await alice('problems/' + p._id, 'PATCH', { status: 'Revision', revisionDate: shiftDay(dayKey(), index - 1) });
  }
  assert.equal((await alice('dashboard/stats')).data.byStatus.Revision, 3);
  const groups = (await alice('dashboard/revisions')).data;
  for (const key of ['overdue', 'today', 'upcoming']) assert.equal(groups[key].length, 1);
  assert.equal((await bob('dashboard/revisions')).data.today.length, 0);
  assert.equal((await alice('dashboard/activity')).data.days[0].count, 1);
  const path = 'problems/' + problems[0]._id;
  await alice(path, 'PATCH', { status: 'Solved', revisionDate: null });
  assert.equal((await alice('dashboard/activity')).data.days[0].count, 1);
  assert.equal((await alice('dashboard/revisions')).data.overdue.length, 0);
  const yesterday = shiftDay(dayKey(), -1);
  await Problem.updateOne({ _id: problems[0]._id }, { $push: { solveHistory: new Date(yesterday) } });
  assert.equal((await alice('dashboard/stats')).data.streak.current, 2);
});

test('Kolkata midnight, duplicate days, grace through today and broken streaks', () => {
  assert.equal(dayKey(new Date('2025-12-31T18:29:59Z')), '2025-12-31');
  assert.equal(dayKey(new Date('2025-12-31T18:30:00Z')), '2026-01-01');
  const days = ['2025-12-31', '2025-12-31', '2026-01-01'];
  assert.deepEqual(streaks(days, '2026-01-02'), { current: 2, longest: 2 });
  assert.deepEqual(streaks(days, '2026-01-03'), { current: 0, longest: 2 });
});

// Replay the exported Postman requests using Node's HTTP client. Collection scripts
// are for Postman itself, so supply their dynamic values explicitly in this test.
test('Postman collection request bodies, paths and headers work in order', async () => {
  const file = new URL('../CodeTrack.postman_collection.json', import.meta.url);
  const collection = JSON.parse(await readFile(file, 'utf8'));
  const values = { email: 'postman@example.com', password: 'test-password', today: dayKey() };
  const replace = text => text.replace(/{{(\w+)}}/g, (_, key) => values[key]);
  const send = client();
  for (const { request } of collection.item) {
    const { method, url, header, body } = request;
    if (method !== 'GET') assert.equal(header.find(h => h.key === 'X-CodeTrack')?.value, '1');
    const path = replace(url.replace('{{baseUrl}}/', ''));
    const status = method === 'POST' && ['auth/register', 'problems'].includes(path) ? 201 : 200;
    const { data } = await send(path, method, body && replace(body.raw), status);
    if (path === 'problems' && method === 'POST') values.problemId = data._id;
  }
  await send('auth/profile', 'GET', undefined, 401);
});
