import { login, signup } from '../api.js';
import { saveSession } from '../session.js';

const form = document.querySelector('#auth-form');
const message = document.querySelector('#login-message');
let creating = false;
document.querySelector('#toggle-mode').addEventListener('click', (event) => {
  creating = !creating;
  document.querySelector('#form-title').textContent = creating ? 'Create your account' : 'Sign in';
  document.querySelector('#submit-button').textContent = creating ? 'Create account' : 'Sign in';
  document.querySelector('#toggle-mode').textContent = creating ? 'I already have an account' : 'Create an account';
  for (const id of ['name', 'name-label', 'role', 'role-label']) document.getElementById(id).hidden = !creating;
  document.querySelector('#password').autocomplete = creating ? 'new-password' : 'current-password';
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.hidden = false;
  message.className = 'message';
  message.textContent = 'Please wait…';
  const values = Object.fromEntries(new FormData(form));
  try {
    const result = creating ? await signup(values) : await login(values);
    saveSession(result);
    location.href = result.user.role === 'organizer' ? '/organizer.html' : '/tickets.html';
  } catch (error) {
    message.className = 'message message-error';
    message.textContent = error.error?.message ?? 'Could not sign in. Please try again.';
  }
});
