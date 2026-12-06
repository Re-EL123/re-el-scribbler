// Shared client-side validation. All validators return { ok, errors: string[] }
// so callers can render field-level messages consistently.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_NAME_LENGTH = 80;

function asText(value) {
  if (typeof value === 'string') return value.trim();
  if (value == null) return '';
  return String(value).trim();
}

export function validateEmail(value) {
  const email = asText(value);
  const errors = [];
  if (!email) {
    errors.push('Email is required.');
  } else if (email.length > MAX_EMAIL_LENGTH) {
    errors.push('Email address is too long.');
  } else if (!EMAIL_RE.test(email)) {
    errors.push('Enter a valid email address.');
  }
  return { ok: errors.length === 0, errors };
}

export function validatePassword(value) {
  const password = typeof value === 'string' ? value : '';
  const errors = [];
  if (!password) {
    errors.push('Password is required.');
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.push(`Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`);
  }
  return { ok: errors.length === 0, errors };
}

export function validateDisplayName(value) {
  const name = asText(value);
  const errors = [];
  if (!name) {
    errors.push('Display name is required.');
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.push(`Display name must be ${MAX_NAME_LENGTH} characters or fewer.`);
  }
  return { ok: errors.length === 0, errors };
}

export function validateConfirmPassword(password, confirmation) {
  const errors = [];
  if (!confirmation) {
    errors.push('Please confirm your password.');
  } else if (password !== confirmation) {
    errors.push('Passwords do not match.');
  }
  return { ok: errors.length === 0, errors };
}

// Advisory only: a weak but long-enough password is still accepted, matching
// the server-side rules in api/auth/signup.js.
export function passwordStrength(value) {
  const password = typeof value === 'string' ? value : '';
  if (!password) return { score: 0, label: '' };
  let score = 1;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (/[a-z]/i.test(password) && /\d/.test(password)) score += 1;
  if (/[^a-z0-9]/i.test(password) && password.length >= 12) score += 1;
  const labels = ['Very weak', 'Weak', 'Fair', 'Strong'];
  return { score: Math.min(score, 4), label: labels[Math.min(score, 4) - 1] };
}

export const BOOK_LIMITS = {
  title: 200,
  author_name: 120,
  subtitle: 200,
  description: 2000
};

function validateText(value, maxLength, requiredMessage) {
  const text = asText(value);
  const errors = [];
  if (!text) {
    if (requiredMessage) errors.push(requiredMessage);
  } else if (text.length > maxLength) {
    errors.push(`Use ${maxLength} characters or fewer.`);
  }
  return { ok: errors.length === 0, errors };
}

export function validateBookForm(values = {}) {
  const fields = {
    title: validateText(values.title, BOOK_LIMITS.title, 'Book title is required.'),
    author_name: validateText(values.author_name, BOOK_LIMITS.author_name, 'Author name is required.'),
    subtitle: validateText(values.subtitle, BOOK_LIMITS.subtitle),
    description: validateText(values.description, BOOK_LIMITS.description)
  };
  return { ok: Object.values(fields).every((result) => result.ok), fields };
}

export function validateProjectInput(input) {
  const { ok, fields } = validateBookForm(input);
  return { ok, errors: Object.values(fields).flatMap((result) => result.errors) };
}

export function validateLoginForm(values = {}) {
  const fields = {
    email: validateEmail(values.email),
    password: validatePassword(values.password)
  };
  return { ok: Object.values(fields).every((result) => result.ok), fields };
}

export function validateRegisterForm(values = {}) {
  const fields = {
    email: validateEmail(values.email),
    password: validatePassword(values.password),
    display_name: validateDisplayName(values.display_name),
    confirm_password: validateConfirmPassword(values.password, values.confirm_password)
  };
  return { ok: Object.values(fields).every((result) => result.ok), fields };
}
