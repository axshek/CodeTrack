// main.js calls these renderers after fetching reports. Chart.js handles the three
// canvas charts. A CSS grid supplies individual dated cells for the contribution map.
import { $, empty, escapeHtml as html, icon, dateLabel } from './ui.js';
import { problemTable } from './problems.js';
import { difficulties } from './options.js';

const colors = ['#22c55e', '#f59e0b', '#ef4444'];
const purple = '#986cff';
const grid = { color: '#2b2b31' };
const axis = { color: '#a1a1aa', font: { size: 11 }, padding: 6 };
const defaults = {
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: { legend: { display: false } }
};

// Release Chart.js observers before removing canvases or redrawing the date range.
export function clearCharts() {
  document.querySelectorAll('canvas').forEach(canvas => Chart.getChart(canvas)?.destroy());
}

// Show independent current-state counts. Revision status and scheduled dates can overlap.
function metrics({ total, byStatus }) {
  const groups = [
    ['Total problems', total, 'layers', 'purple'], ['Solved', byStatus.Solved, 'circle-check', 'green'],
    ['Unsolved', byStatus.Unsolved, 'circle-dashed', 'blue'], ['For revision', byStatus.Revision, 'calendar-clock', 'orange']
  ];
  return `<div class="metrics">${groups.map(([label, count, symbol, color]) =>
    `<section class="card metric"><span class="tile ${color}">${icon(symbol)}</span>
      <div><p>${label}</p><strong>${count}</strong></div></section>`).join('')}</div>`;
}

// Pair difficulty totals with solved counts. A neutral empty ring avoids fabricated solves.
function progressCard(stats) {
  const rows = difficulties.map(level => `<div><span class="dot ${level}"></span>${level}
    <b>${stats.solvedByDifficulty[level]} <em>/ ${stats.byDifficulty[level]}</em></b></div>`);
  return `<section class="card progress"><h2>Difficulty breakdown</h2>
    <div class="distribution"><div class="ring">
      <canvas id="difficulty" role="img" aria-label="Problem totals by difficulty"></canvas>
      <div><strong>${stats.total}</strong><small>Problems</small></div></div>
    <div class="legend"><small>Solved / total</small>${rows.join('')}</div></div>
    <div class="completion">Overall progress <b>${stats.completion}%</b></div>
    <progress value="${stats.completion}" max="100" aria-label="Overall progress"></progress></section>`;
}

// Transform the count object into arrays using the same order for labels, colors and values.
function drawRing(stats) {
  const values = difficulties.map(level => stats.byDifficulty[level]);
  new Chart($('#difficulty'), {
    type: 'doughnut',
    data: { labels: difficulties, datasets: [{
      data: stats.total ? values : [1], backgroundColor: stats.total ? colors : ['#303037'],
      borderColor: '#18181b', borderWidth: 3, borderRadius: 4
    }] },
    options: { ...defaults, cutout: '78%', plugins: {
      ...defaults.plugins, tooltip: { enabled: Boolean(stats.total) }
    } }
  });
}

// Fill missing days, working backward from the server's Kolkata date. UTC here
// is just arithmetic on day labels, independent of the browser's time zone.
function calendar({ days, today }, length) {
  const counts = new Map(days.map(item => [item.day, item.count]));
  return Array.from({ length }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - length + 1 + index);
    const day = date.toISOString().slice(0, 10);
    return { day, count: counts.get(day) ?? 0 };
  });
}

// Prepare a chart container with streaks and a selectable range.
function activityCard(streak) {
  return `<section class="card activity"><div class="card-head"><h2>Solving activity</h2>
    <select id="range" aria-label="Activity range"><option value="7">Last 7 days</option>
    <option value="14" selected>Last 14 days</option><option value="30">Last 30 days</option></select></div>
    <div class="streak">${icon('flame')}<b>${streak.current} day${streak.current === 1 ? '' : 's'}</b> current streak
    <span>Best ${streak.longest}d</span></div>
    <div class="line"><canvas id="activity" role="img" aria-label="Problems solved each day"></canvas></div></section>`;
}

// Redraw just the activity chart on range change, reusing the fetched report.
function drawActivity(activity) {
  const canvas = $('#activity');
  Chart.getChart(canvas)?.destroy();
  const days = calendar(activity, Number($('#range').value));
  const fill = canvas.getContext('2d').createLinearGradient(0, 0, 0, 190);
  fill.addColorStop(0, '#8b5cf665');
  fill.addColorStop(1, '#8b5cf600');
  new Chart(canvas, {
    type: 'line',
    data: {
      labels: days.map(item => dateLabel(item.day).slice(0, -5)),
      datasets: [{
        label: 'Solved', data: days.map(item => item.count), borderColor: purple, backgroundColor: fill,
        fill: true, borderWidth: 2.5, pointRadius: days.length > 14 ? 0 : 3,
        pointBackgroundColor: purple, cubicInterpolationMode: 'monotone'
      }]
    },
    options: { ...defaults, interaction: { intersect: false, mode: 'index' }, scales: {
      x: { grid: { display: false }, ticks: { ...axis, maxTicksLimit: 7, maxRotation: 0 } },
      y: { beginAtZero: true, suggestedMax: 3, ticks: { ...axis, precision: 0 }, grid, border: { display: false } }
    } }
  });
}

// Split each horizontal bar into solved and remaining problems.
function drawTopics(rows) {
  if (!rows.length) return;
  const canvas = $('#topics');
  canvas.parentElement.style.height = Math.max(165, rows.length * 38) + 'px';
  new Chart(canvas, {
    type: 'bar', data: {
      labels: rows.map(row => row.topic),
      datasets: [
        { label: 'Solved', data: rows.map(row => row.solved), backgroundColor: purple },
        { label: 'Remaining', data: rows.map(row => row.total - row.solved), backgroundColor: '#42424d' }
      ]
    },
    options: { ...defaults, indexAxis: 'y', barThickness: 13, scales: {
      x: { stacked: true, ticks: { ...axis, precision: 0 }, grid },
      y: { stacked: true, ticks: { ...axis, autoSkip: false }, grid: { display: false } }
    } }
  });
}

// Align weeks Sunday to Saturday and leave future days off the grid.
function heatmap(activity) {
  const weekday = new Date(activity.today).getUTCDay();
  const days = calendar(activity, 51 * 7 + weekday + 1);
  const cells = days.map(({ count, day }) => {
    const description = `${dateLabel(day)} · ${count} solved`;
    return `<span role="img" aria-label="${description}" title="${description}" class="level${Math.min(count, 4)}"></span>`;
  });
  const total = days.reduce((sum, item) => sum + item.count, 0);
  return `<section class="card heat"><div class="card-head"><h2>Daily activity</h2><small>${total} solves · 52 weeks</small></div>
    <div class="scroll"><div class="grid">${cells.join('')}</div></div>
    <small>Fewer ${[0, 1, 2, 3, 4].map(n => `<span class="level${n}"></span>`).join('')} More</small></section>`;
}

// Reuse the same problem actions in the dashboard preview and full revision queue.
function revisionRows(rows, compact = false) {
  return rows.map(p => `<div class="revision-row">
    <span class="tile purple">${icon('calendar-days')}</span><div>
    <button class="link title-link" data-action="detail" data-id="${p._id}">${html(p.title)}</button>
    <small>${p.revisionDate ? dateLabel(p.revisionDate) : 'No date'} · ${p.difficulty}</small></div>
    ${compact ? '' : `<button class="icon" data-id="${p._id}" data-action="schedule" title="Reschedule" aria-label="Reschedule">${icon('calendar-plus')}</button>`}
    <button class="icon" data-id="${p._id}" data-action="solve" title="Complete revision" aria-label="Complete revision">${icon('circle-check')}</button>
  </div>`).join('');
}

// Display all four server-defined groups, including overdue and undated work.
export function renderRevisions(groups) {
  const labels = { overdue: 'Overdue', today: 'Today', upcoming: 'Upcoming', unscheduled: 'Unscheduled' };
  $('#view').innerHTML = `<div class="queues">${Object.entries(labels).map(([key, label]) =>
    `<section class="card"><h2>${label} <em>${groups[key].length}</em></h2>
      ${revisionRows(groups[key]) || '<p class="quiet">Nothing here.</p>'}</section>`).join('')}</div>`;
}

// Render overview or analytics after main.js resolves all requests for the active view.
export function renderDashboard(stats, activity, { recent, revisions, topics }) {
  let lower;
  if (topics) {
    lower = heatmap(activity) + `<section class="card"><div class="card-head"><h2>Topic progress</h2>
      <small><span class="dot"></span> Solved / remaining</small></div>
      ${topics.length ? '<div class="bars"><canvas id="topics" role="img" aria-label="Solved and remaining per topic"></canvas></div>'
        : empty('No topics yet', 'Your problems will appear here.')}</section>`;
  } else {
    const due = [...revisions.today, ...revisions.upcoming].slice(0, 4);
    lower = `<div class="lower"><section class="card"><div class="card-head"><h2>Recent problems</h2>
      <a href="#problems">View all ${icon('arrow-up-right')}</a></div>${problemTable(recent, true)}</section>
      <section class="card"><div class="card-head"><h2>Upcoming revisions</h2>
      <a href="#revision">View all ${icon('arrow-up-right')}</a></div>
      ${revisions.overdue.length ? `<a class="warning" href="#revision">${revisions.overdue.length} overdue</a>` : ''}
      ${revisionRows(due, true) || empty('No upcoming revisions', 'Schedule a date on any problem.', 'calendar-check')}</section></div>`;
  }
  $('#view').innerHTML = metrics(stats) + `<div class="charts">${activityCard(stats.streak)}${progressCard(stats)}</div>` + lower;
  drawRing(stats);
  drawActivity(activity);
  $('#range').addEventListener('change', () => drawActivity(activity));
  if (topics) {
    drawTopics(topics);
    $('.scroll').scrollLeft = $('.grid').scrollWidth;
  }
}
