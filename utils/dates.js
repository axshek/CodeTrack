// Controllers, seed and tests use one calendar so midnight on the host cannot shift activity.
export const zone = 'Asia/Kolkata';
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
});

// Format an instant as an Indian calendar day, e.g. 2026-03-08.
export function dayKey(date = new Date()) {
  return formatter.format(date);
}

// Shift an ISO day by whole days. UTC arithmetic avoids host daylight saving changes.
export function shiftDay(day, offset) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

// Scan sorted distinct days once. Yesterday's run is still active until today ends.
export function streaks(days, today = dayKey()) {
  let longest = 0;
  let run = 0;
  let previous;
  for (const day of [...new Set(days)].sort()) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const current = previous === today || previous === shiftDay(today, -1) ? run : 0;
  return { current, longest };
}
