// login.html and register.html share form handling. The server sets the HttpOnly cookie.
import { api } from './api.js';

const form = document.querySelector('#account');
const password = form.elements.password;
const reveal = document.querySelector('#reveal');
lucide.createIcons();

reveal.addEventListener('click', () => {
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  reveal.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  reveal.innerHTML = visible ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
  lucide.createIcons();
});

// Convert named inputs into JSON and navigate only after the account request succeeds.
form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = form.querySelector('[type=submit]');
  const message = document.querySelector('#message');
  submit.disabled = true;
  message.textContent = '';
  try {
    const values = Object.fromEntries(new FormData(form));
    await api('auth/' + form.dataset.action, 'POST', values);
    location.replace('/');
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
