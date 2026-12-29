// index.html loads this entry point to check the account, handle navigation and
// coordinate dashboard reports, lists and delegated button clicks.
import { api } from './api.js';
import { $, empty, skeleton, toast, escapeHtml as html, dateLabel } from './ui.js';
import { mountList, problemAction } from './problems.js';
import { clearCharts, renderDashboard, renderRevisions } from './dashboard.js';

const pages = {
  dashboard: ['Dashboard', 'An overview of your DSA progress.'],
  problems: ['All Problems', 'Manage your practice library.'],
  bookmarks: ['Bookmarks', 'Problems you saved for later.'],
  revision: ['Revision', 'Review your queue and schedule another attempt. Dates use IST.'],
  analytics: ['Analytics', 'Explore your solving patterns and progress by topic.'],
  profile: ['Profile', 'Your CodeTrack account.']
};
let user;
let refreshList;
let navigation = 0;
const mobile = matchMedia('(max-width: 800px)');

// Update the mobile drawer or desktop rail and expose its state to assistive technology.
function menu(open) {
  const drawer = mobile.matches && open;
  document.body.classList.toggle('drawer', drawer);
  document.body.classList.toggle('collapsed', !mobile.matches && !open);
  $('header button').setAttribute('aria-expanded', String(open));
  $('#sidebar').inert = mobile.matches && !drawer;
}

// Use hash navigation for back/forward history. A navigation counter prevents slow
// reports from replacing a newer page when the user clicks away during a request.
async function render() {
  const version = ++navigation;
  const key = location.hash.slice(1);
  const page = Object.hasOwn(pages, key) ? key : 'dashboard';
  const [title, subtitle] = pages[page];
  document.title = title + ' · CodeTrack';
  $('#title').textContent = $('#section').textContent = title;
  $('#subtitle').textContent = subtitle;
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  refreshList = null;
  clearCharts();
  $('#view').innerHTML = skeleton;
  try {
    if (page === 'problems' || page === 'bookmarks') {
      refreshList = mountList(page === 'bookmarks');
    } else if (page === 'profile') {
      $('#view').innerHTML = `<section class="card profile"><h2>Account details</h2><dl>
        <dt>Name</dt><dd>${html(user.name)}</dd><dt>Email</dt><dd>${html(user.email)}</dd>
        <dt>Member since</dt><dd>${dateLabel(user.createdAt)}</dd><dt>Activity time zone</dt><dd>Asia/Kolkata</dd></dl></section>`;
    } else if (page === 'revision') {
      const { data } = await api('dashboard/revisions');
      if (version === navigation) renderRevisions(data);
    } else {
      const analytics = page === 'analytics';
      const paths = analytics ? ['dashboard/topics'] : ['problems?limit=5', 'dashboard/revisions'];
      const reports = await Promise.all(['dashboard/stats', 'dashboard/activity', ...paths].map(path => api(path)));
      if (version !== navigation) return;
      const [stats, activity, third, fourth] = reports.map(report => report.data);
      const extra = analytics ? { topics: third } : { recent: third, revisions: fourth };
      renderDashboard(stats, activity, extra);
    }
    lucide.createIcons();
  } catch (error) {
    if (version === navigation) showFailure(error);
  }
}

// Provide recovery for network failures on the initial account or report request.
function showFailure(error) {
  $('#view').innerHTML = empty('Could not open this page', html(error.message), 'circle-alert') +
    '<button data-action="retry">Retry</button>';
  lucide.createIcons();
}

// Delegate clicks so buttons inside dynamically created tables need no individual listeners.
document.addEventListener('click', async event => {
  if (mobile.matches && event.target.closest('nav a')) menu(false);
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action } = button.dataset;
  if (action === 'menu') {
    const open = $('header button').getAttribute('aria-expanded') !== 'true';
    menu(open);
    if (!mobile.matches) {
      try {
        localStorage.setItem('sidebarOpen', JSON.stringify(open));
      } catch {
        // Private browsing can disable preference storage. The toggle still works.
      }
    }
    return;
  }
  if (action === 'retry') return location.reload();
  button.disabled = true;
  try {
    if (action === 'logout') {
      await api('auth/logout', 'POST');
      location.replace('/login.html');
    } else {
      await problemAction(button);
    }
  } catch (error) {
    const alert = document.querySelector('dialog[open] [role=alert]');
    if (alert) alert.textContent = error.message;
    else toast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && mobile.matches) menu(false);
});
// JSON.parse restores a boolean. The string "false" by itself would be truthy.
function restoreMenu() {
  let open = true;
  try {
    open = JSON.parse(localStorage.getItem('sidebarOpen')) ?? true;
  } catch {
    // Use the expanded layout when the saved preference is unavailable.
  }
  menu(!mobile.matches && open);
}
mobile.addEventListener('change', restoreMenu);
restoreMenu();
lucide.createIcons();

// Top-level await pauses module initialization until the server verifies the cookie.
try {
  const response = await api('auth/profile');
  user = response.data;
  $('#username').textContent = user.name;
  $('#avatar').textContent = user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  window.addEventListener('hashchange', render);
  document.addEventListener('problems-changed', () => refreshList ? refreshList() : render());
  await render();
} catch (error) {
  showFailure(error);
}
