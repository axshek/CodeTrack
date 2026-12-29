// Small DOM helpers used by main, problems and dashboard keep dynamic markup safe and consistent.
export const $ = selector => document.querySelector(selector);
export const icon = name => `<i data-lucide="${name}"></i>`;
export const skeleton = '<div class="skeleton" aria-label="Loading" role="status"></div>';

// Convert data into escaped text before inserting it into an HTML template or attribute.
export function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
}

// Date-only revision values and full timestamps are both displayed in India time.
export function dateLabel(value) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata'
  });
}

// Render an empty state for a list that has no matching database rows.
export function empty(title, hint, symbol = 'inbox') {
  return `<div class="empty">${icon(symbol)}<b>${title}</b><p>${hint}</p></div>`;
}

let timeout;
// Show the latest message, cancelling the old timer so rapid saves remain readable.
export function toast(message, failed = false) {
  const target = $('#toast');
  target.textContent = message;
  target.className = failed ? 'visible failed' : 'visible';
  clearTimeout(timeout);
  timeout = setTimeout(() => { target.className = ''; }, 3200);
}
