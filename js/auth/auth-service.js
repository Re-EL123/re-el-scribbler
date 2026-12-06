import { CONFIG } from '../config.js';
import { initUI, markReady, refreshIcons } from '../core/ui.js';
import {
  validateEmail,
  validatePassword,
  validateDisplayName,
  validateConfirmPassword,
  validateLoginForm,
  validateRegisterForm,
  passwordStrength
} from '../utils/validation.js';

const STORAGE_KEY = 'scribbler.session';

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
}

function normalise(authPayload) {
  return {
    access_token: authPayload.access_token,
    refresh_token: authPayload.refresh_token,
    expires_at: Date.now() + (authPayload.expires_in ? authPayload.expires_in * 1000 : 3600 * 1000),
    user: {
      id: authPayload.user.id,
      email: authPayload.user.email,
      display_name:
        authPayload.user.user_metadata?.display_name ||
        authPayload.user.display_name ||
        (authPayload.user.email || '').split('@')[0]
    }
  };
}

export function getSession() {
  return loadSession();
}

export function setDisplayName(displayName) {
  const session = loadSession();
  if (!session?.user) return null;
  session.user.display_name = displayName;
  saveSession(session);
  return session.user;
}

export function getSessionExpiry() {
  return loadSession()?.expires_at || null;
}

export function getToken() {
  const session = loadSession();
  return session ? session.access_token : null;
}

export function isAuthenticated() {
  return Boolean(loadSession()?.access_token);
}

export async function refreshSession() {
  const session = loadSession();
  if (!session?.refresh_token) return null;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify({ refresh_token: session.refresh_token })
  });
  if (!res.ok) {
    clearSession();
    return null;
  }
  const data = await res.json();
  const next = normalise(data);
  saveSession(next);
  return next;
}

export async function signIn(email, password) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data.error_description || data.msg || data.error || 'Invalid email or password';
    throw new Error(message);
  }
  const session = normalise(data);
  saveSession(session);
  return session;
}

export async function signUp(email, password, displayName) {
  const res = await fetch(`${CONFIG.API_BASE}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, display_name: displayName })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data?.error?.message || 'Could not create your account');
  }
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in ? data.expires_in * 1000 : 3600 * 1000),
    user: data.user
  };
  saveSession(session);
  return session;
}

export async function signOut() {
  const session = loadSession();
  clearSession();
  if (session?.access_token) {
    fetch(`${CONFIG.SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: CONFIG.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`
      }
    }).catch(() => {});
  }
}

/* ---------- Auth form UX ---------- */

const STATUS_ICONS = {
  loading: 'status-loading',
  error: 'status-error',
  success: 'status-success'
};

function setStatus(form, message, type) {
  let box = form.querySelector('.auth-status');
  if (!box) {
    box = document.createElement('div');
    box.className = 'auth-status';
    box.setAttribute('role', 'alert');
    box.setAttribute('aria-live', 'polite');
    box.innerHTML =
      '<i data-lucide="loader-circle" class="status-icon status-loading" aria-hidden="true" hidden></i>' +
      '<i data-lucide="circle-alert" class="status-icon status-error" aria-hidden="true" hidden></i>' +
      '<i data-lucide="circle-check" class="status-icon status-success" aria-hidden="true" hidden></i>' +
      '<span data-status-text></span>';
    form.insertBefore(box, form.firstChild);
    refreshIcons(box);
  }

  const text = box.querySelector('[data-status-text]') || box;
  text.textContent = message || '';
  box.hidden = !message;
  box.classList.remove('auth-status-error', 'auth-status-success', 'auth-status-loading');
  box.querySelectorAll('.status-icon').forEach((icon) => {
    icon.setAttribute('hidden', '');
  });
  if (message && STATUS_ICONS[type]) {
    box.classList.add(`auth-status-${type}`);
    // SVG elements do not reflect the .hidden IDL property - use the attribute.
    const icon = box.querySelector(`.${STATUS_ICONS[type]}`);
    if (icon) icon.removeAttribute('hidden');
  }
}

function setFieldError(form, name, messages) {
  const group = form.querySelector(`[data-field="${name}"]`);
  const error = group?.querySelector('.field-error');
  const input = group?.querySelector('input');
  if (!group || !error || !input) return;

  let text = error.querySelector('span');
  if (!text) {
    text = document.createElement('span');
    error.appendChild(text);
  }
  const visible = Array.isArray(messages) ? messages.length > 0 : Boolean(messages);
  text.textContent = visible ? (Array.isArray(messages) ? messages[0] : messages) : '';
  error.hidden = !visible;
  group.classList.toggle('has-error', visible);
  input.setAttribute('aria-invalid', String(visible));
}

function setSubmitting(form, config, busy) {
  const button = form.querySelector('[data-auth-submit]');
  if (!button) return;
  button.disabled = busy;
  button.dataset.loading = String(busy);
  const label = button.querySelector('[data-button-label]');
  if (label) label.textContent = busy ? config.loadingLabel : config.submitLabel;
  const defaultIcon = button.querySelector('.btn-icon:not(.btn-spinner)');
  const spinner = button.querySelector('.btn-spinner');
  if (defaultIcon) defaultIcon.toggleAttribute('hidden', busy);
  if (spinner) spinner.toggleAttribute('hidden', !busy);
}

function readValues(form) {
  const values = {};
  form.querySelectorAll('[data-field] input').forEach((input) => {
    if (input.name) values[input.name] = input.value;
  });
  return values;
}

function updateStrength(form) {
  const input = form.querySelector('#password');
  const meter = form.querySelector('[data-strength]');
  const label = form.querySelector('[data-strength-label]');
  if (!input || !meter || !label) return;
  const { score, label: strength } = passwordStrength(input.value);
  meter.dataset.score = String(score);
  label.textContent = input.value ? `${strength} password.` : 'Use at least 8 characters.';
}

function setupPasswordToggles(form) {
  form.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = form.querySelector(`#${button.getAttribute('aria-controls')}`);
      if (!input) return;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      const visibleIcon = button.querySelector('.icon-visible');
      const hiddenIcon = button.querySelector('.icon-hidden');
      if (visibleIcon) visibleIcon.toggleAttribute('hidden', show);
      if (hiddenIcon) hiddenIcon.toggleAttribute('hidden', !show);
      input.focus();
      if (start != null && end != null) input.setSelectionRange(start, end);
    });
  });
}

function friendlyError(message, config) {
  const fallback = message || config.fallbackError;
  if (config.kind !== 'login') return fallback;
  const lower = String(message).toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Incorrect email or password. Please try again.';
  if (lower.includes('email not confirmed')) return 'Please confirm your email address before signing in.';
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return fallback;
}

const FORM_CONFIGS = {
  'login-form': {
    kind: 'login',
    validate: validateLoginForm,
    fields: {
      email: (values) => validateEmail(values.email),
      password: (values) => validatePassword(values.password)
    },
    loadingLabel: 'Signing in...',
    successMessage: 'Signed in. Opening your dashboard...',
    submitLabel: 'Sign In',
    fallbackError: 'Could not sign in. Please try again.',
    submit: (values) => signIn(values.email.trim(), values.password)
  },
  'register-form': {
    kind: 'register',
    validate: validateRegisterForm,
    fields: {
      email: (values) => validateEmail(values.email),
      display_name: (values) => validateDisplayName(values.display_name),
      password: (values) => validatePassword(values.password),
      confirm_password: (values) => validateConfirmPassword(values.password, values.confirm_password)
    },
    loadingLabel: 'Creating your account...',
    successMessage: 'Account created. Opening your dashboard...',
    submitLabel: 'Sign Up',
    fallbackError: 'Could not create your account. Please try again.',
    submit: (values) => signUp(values.email.trim(), values.password, values.display_name.trim())
  }
};

function setupAuthForm(form, config) {
  const touched = new Set();

  form.querySelectorAll('[data-field]').forEach((group) => {
    const name = group.dataset.field;
    const input = group.querySelector('input');
    const validator = config.fields[name];
    if (!input || !validator) return;

    const check = (force = false) => {
      if (!force && !touched.has(name)) return;
      setFieldError(form, name, validator(readValues(form)).errors);
    };

    input.addEventListener('blur', () => {
      touched.add(name);
      check(true);
    });

    input.addEventListener('input', () => {
      check();
      if (name === 'password' || name === 'confirm_password') {
        const other = name === 'password' ? 'confirm_password' : 'password';
        if (touched.has(other)) {
          setFieldError(form, other, config.fields[other](readValues(form)).errors);
        }
      }
      const status = form.querySelector('.auth-status');
      if (status && status.classList.contains('auth-status-error')) setStatus(form, '', null);
    });

    if (name === 'password') updateStrength(form);
  });

  setupPasswordToggles(form);
  const passwordInput = form.querySelector('#password');
  if (passwordInput) passwordInput.addEventListener('input', () => updateStrength(form));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = readValues(form);
    const result = config.validate(values);
    let firstInvalid = null;

    Object.entries(result.fields).forEach(([name, fieldResult]) => {
      touched.add(name);
      setFieldError(form, name, fieldResult.ok ? [] : fieldResult.errors);
      if (!fieldResult.ok && !firstInvalid) {
        firstInvalid = form.querySelector(`[data-field="${name}"] input`);
      }
    });

    if (!result.ok) {
      setStatus(form, 'Please fix the highlighted fields.', 'error');
      firstInvalid?.focus();
      return;
    }

    setStatus(form, config.loadingLabel, 'loading');
    setSubmitting(form, config, true);
    try {
      await config.submit(values);
      setStatus(form, config.successMessage, 'success');
      location.replace('dashboard.html');
    } catch (err) {
      setStatus(form, friendlyError(err?.message, config), 'error');
      setSubmitting(form, config, false);
    }
  });
}

function initAuthPages() {
  const forms = Object.entries(FORM_CONFIGS).filter(([id]) => document.getElementById(id));
  if (!forms.length) return;

  initUI();
  markReady();

  if (isAuthenticated()) {
    location.replace('dashboard.html');
    return;
  }

  forms.forEach(([id, config]) => setupAuthForm(document.getElementById(id), config));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAuthPages);
} else {
  initAuthPages();
}
