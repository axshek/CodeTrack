// All browser modules use this Fetch wrapper so cookies, JSON and errors work the same way.

// Accept a relative endpoint, verb and optional object. Resolve to the JSON envelope
// or reject with an Error that the form or toast can present.
export async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CodeTrack': '1' },
    body: JSON.stringify(body)
  });
  // fetch resolves even for 4xx and 5xx. Only network failures reject automatically.
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && !['auth/login', 'auth/register'].includes(path)) location.replace('/login.html');
    throw new Error(result.error ?? 'Request failed.');
  }
  return result;
}
