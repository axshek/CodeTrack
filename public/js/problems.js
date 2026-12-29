// main.js delegates problem actions here. dashboard.js reuses the same rows, so
// opening, editing or bookmarking a problem works from any list.
import { api } from './api.js';
import { $, escapeHtml as html, empty, icon, dateLabel, skeleton, toast } from './ui.js';
import { difficulties, platforms, topics, statuses } from './options.js';

const editor = $('#editor');
const form = $('#problem-form');
const popup = $('#popup');
const choices = { topic: topics, difficulty: difficulties, platform: platforms, status: statuses };
const options = values => values.map(value => `<option>${value}</option>`).join('');
for (const [key, values] of Object.entries(choices)) {
  form.elements[key].innerHTML = options(values);
}

// A closure retains one timer between input events. Only the final keystroke triggers a fetch.
function debounce(callback, delay) {
  let timer;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(callback, delay);
  };
}

// Build accessible icon actions. IDs are server-generated MongoDB ObjectIds.
function action(name, label, symbol, id, active = false) {
  return `<button class="icon ${active ? 'active' : ''}" title="${label}" aria-label="${label}"
    data-action="${name}" data-id="${id}">${icon(symbol)}</button>`;
}

// Render a shared table. Compact dashboard rows lead to the full detail dialog.
export function problemTable(rows, compact = false) {
  if (!rows.length) return empty('No problems yet', 'Add your first problem to start tracking.', 'list-plus');
  const body = rows.map(p => `<tr>
    <td><button class="link title-link" data-action="detail" data-id="${p._id}">${html(p.title)}</button>
      <small>${html(p.topic)}${compact ? '' : ' · ' + html(p.platform)}</small></td>
    <td><span class="${p.difficulty}">${p.difficulty}</span></td>
    <td><span class="badge ${p.status}">${p.status}</span></td>
    <td><div class="actions">
      ${compact ? '' : action('solve', 'Mark solved', 'circle-check', p._id, p.status === 'Solved')
        + action('schedule', 'Mark for revision', 'calendar-clock', p._id)
        + action('edit', 'Edit problem', 'pencil', p._id)}
      ${action('bookmark', p.bookmarked ? 'Remove bookmark' : 'Bookmark', 'bookmark', p._id, p.bookmarked)}
      ${compact ? '' : action('delete', 'Delete problem', 'trash-2', p._id)}
    </div></td></tr>`).join('');
  return `<div class="table-wrap"><table class="${compact ? 'compact' : ''}">
    <thead><tr><th>Problem</th><th>Difficulty</th><th>Status</th><th aria-label="Actions"></th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

// Create filters once per page visit. Refresh only the results to preserve typing focus.
// Each invocation owns its page number and request counter, even after hash navigation.
export function mountList(bookmarks) {
  const filters = Object.keys(choices).map(key =>
    `<select name="${key}" aria-label="Filter by ${key}"><option value="">${key[0].toUpperCase() + key.slice(1)}</option>
      ${options(choices[key])}</select>`).join('');
  $('#view').innerHTML = `<form id="filters">
    <div class="field">${icon('search')}<input type="search" name="search" placeholder="Search by title…" aria-label="Search by title" maxlength="150"></div>
    ${filters}
    <select name="sort" aria-label="Sort"><option value="newest">Newest first</option>
      <option value="oldest">Oldest first</option><option value="difficulty">Easy to hard</option></select>
    ${bookmarks ? '' : '<label class="check"><input type="checkbox" name="bookmarked" value="true">Bookmarked</label>'}
    <button type="reset">${icon('rotate-ccw')}Reset</button>
  </form><section class="card" id="results"></section>`;
  const controls = $('#filters');
  const results = $('#results');
  let page = 1;
  let request = 0;

  // Ignore responses superseded by newer filters. Step back after deleting the last row.
  async function refresh() {
    const current = ++request;
    const params = new URLSearchParams({ page, limit: 10 });
    for (const [key, value] of new FormData(controls)) {
      if (value) params.set(key, value);
    }
    if (bookmarks) params.set('bookmarked', 'true');
    results.innerHTML = skeleton;
    try {
      const { data, pagination } = await api('problems?' + params);
      if (current !== request || !results.isConnected) return;
      const { total, pages } = pagination;
      if (page > 1 && !data.length) {
        page = Math.max(1, pages);
        return refresh();
      }
      results.innerHTML = !total ? empty('No matching problems', 'Try resetting filters or adding a problem.') :
        problemTable(data) + `<footer><span>${total} problems · Page ${page} of ${pages}</span>
        <button data-page="-1" ${page <= 1 ? 'disabled' : ''}>Previous</button>
        <button data-page="1" ${page >= pages ? 'disabled' : ''}>Next</button></footer>`;
    } catch (error) {
      results.innerHTML = empty('Could not load problems', html(error.message), 'circle-alert') +
        '<footer><button data-page="0">Retry</button></footer>';
    }
    lucide.createIcons();
  }

  const restart = () => { page = 1; refresh(); };
  controls.elements.search.addEventListener('input', debounce(restart, 300));
  controls.addEventListener('change', event => { if (event.target.name !== 'search') restart(); });
  // The browser resets field values after dispatching the reset event.
  controls.addEventListener('reset', () => setTimeout(restart, 0));
  controls.addEventListener('submit', event => { event.preventDefault(); restart(); });
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (button) {
      page += Number(button.dataset.page);
      refresh();
    }
  });
  refresh();
  return refresh;
}

// Reset stale values, then copy the selected problem into named HTML controls for editing.
function openEditor(problem) {
  popup.close();
  form.reset();
  form.dataset.id = problem?._id ?? '';
  $('#editor-title').textContent = problem ? 'Edit Problem' : 'Add Problem';
  $('.form-error').textContent = '';
  for (const input of form.elements) {
    if (!input.name || !problem) continue;
    if (input.type === 'checkbox') input.checked = problem.bookmarked;
    else input.value = problem[input.name] ?? '';
  }
  editor.showModal();
  editor.scrollTop = 0;
}

// Serialize checkbox and nullable date explicitly because FormData returns strings.
form.addEventListener('submit', async event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  values.bookmarked = form.elements.bookmarked.checked;
  values.revisionDate ||= null;
  const id = form.dataset.id;
  const submit = event.submitter;
  submit.disabled = true;
  try {
    await api(id ? 'problems/' + id : 'problems', id ? 'PATCH' : 'POST', values);
    editor.close();
    changed(id ? 'Problem updated' : 'Problem added');
  } catch (error) {
    $('.form-error').textContent = error.message;
    $('.form-error').scrollIntoView({ block: 'nearest' });
  } finally {
    submit.disabled = false;
  }
});

// Let the current page decide what data to refetch after a successful write.
function changed(message) {
  popup.close();
  toast(message);
  document.dispatchEvent(new Event('problems-changed'));
}

// Display details, a scheduling form or a destructive confirmation in one native dialog.
function openPopup(p, mode) {
  const id = p._id;
  let content;
  if (mode === 'delete') {
    content = `<p>Delete this problem, its notes and its solving history? This cannot be undone.</p>
      <footer><button data-action="close">Cancel</button><button class="danger" data-action="confirm" data-id="${id}">Delete</button></footer>`;
  } else if (mode === 'schedule') {
    content = `<form id="schedule"><label>Revision date (IST)<input type="date" name="date" value="${p.revisionDate || ''}"></label>
      <p>Leave blank to mark for revision without a date.</p>
      <footer><button type="button" data-action="close">Cancel</button><button class="primary">Save revision</button></footer></form>`;
  } else {
    const fields = {
      Topic: [p.topic, p.subtopic].filter(Boolean).join(' · '), Platform: p.platform,
      Difficulty: p.difficulty, Status: p.status, Time: p.timeComplexity, Space: p.spaceComplexity,
      'Last solved': p.solvedAt && dateLabel(p.solvedAt), Revision: p.revisionDate && dateLabel(p.revisionDate),
      Description: p.description, Notes: p.notes
    };
    const links = [['Problem', p.problemLink], ['Solution', p.solutionLink]]
      .filter(([, url]) => /^https?:\/\//i.test(url))
      .map(([name, url]) => `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${name} ${icon('external-link')}</a>`);
    content = `<dl>${Object.entries(fields).filter(([, value]) => value)
      .map(([name, value]) => `<dt>${name}</dt><dd>${html(value)}</dd>`).join('')}</dl>
      <div class="links">${links.join('')}</div><footer>
      ${action('delete', 'Delete problem', 'trash-2', id)}
      ${action('bookmark', p.bookmarked ? 'Remove bookmark' : 'Bookmark', 'bookmark', id, p.bookmarked)}
      <button data-action="edit" data-id="${id}">Edit</button>
      <button data-action="schedule" data-id="${id}">Revision</button>
      <button class="primary" data-action="solve" data-id="${id}">Mark solved</button></footer>`;
  }
  popup.innerHTML = `<div class="dialog-head"><h2 id="popup-title">${html(p.title)}</h2>
    <button class="icon" data-action="close" aria-label="Close">${icon('x')}</button></div>${content}<p role="alert"></p>`;
  lucide.createIcons();
  if (!popup.open) popup.showModal();
  popup.scrollTop = 0;
  const schedule = $('#schedule');
  schedule?.addEventListener('submit', async event => {
    event.preventDefault();
    const revisionDate = event.target.elements.date.value || null;
    event.submitter.disabled = true;
    try {
      await api('problems/' + id, 'PATCH', { status: 'Revision', revisionDate });
      changed('Revision saved');
    } catch (error) {
      $('#popup [role=alert]').textContent = error.message;
      event.submitter.disabled = false;
    }
  });
}

// Translate delegated button actions into the corresponding API call or dialog.
export async function problemAction(button) {
  const { action, id } = button.dataset;
  if (action === 'close') return button.closest('dialog').close();
  if (action === 'add') return openEditor();
  const path = 'problems/' + id;
  if (action === 'confirm') {
    await api(path, 'DELETE');
    return changed('Problem deleted');
  }
  if (action === 'solve') {
    await api(path, 'PATCH', { status: 'Solved', revisionDate: null });
    return changed('Marked solved');
  }
  if (action === 'bookmark') {
    const bookmarked = !button.classList.contains('active');
    await api(path, 'PATCH', { bookmarked });
    return changed(bookmarked ? 'Bookmark added' : 'Bookmark removed');
  }
  const { data } = await api(path);
  if (action === 'edit') openEditor(data);
  else openPopup(data, action);
}
