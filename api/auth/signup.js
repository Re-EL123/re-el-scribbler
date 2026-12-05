import { withApi } from '../../lib/handler.js';
import { ok, fail, ApiError } from '../../lib/respond.js';
import { serviceClient } from '../../lib/supabase.js';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default withApi(async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const { email, password, display_name } = req.body || {};
  const emailInput = String(email || '').trim();
  const passwordInput = String(password || '');
  const nameInput = String(display_name || '').trim();

  if (emailInput.length > 254) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Email address is too long');
  }
  if (!emailInput || !EMAIL_RE.test(emailInput)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Enter a valid email address');
  }
  if (!passwordInput || passwordInput.length < 8) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters');
  }
  if (passwordInput.length > 128) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password must be 128 characters or fewer');
  }
  if (!nameInput) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Display name is required');
  }
  if (nameInput.length > 80) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Display name must be 80 characters or fewer');
  }

  const cleanEmail = emailInput.toLowerCase();
  const cleanName = nameInput;
  const supabase = serviceClient();

  const { data, error } = await supabase.auth.admin.createUser({
    email: cleanEmail,
    password: passwordInput,
    email_confirm: true,
    user_metadata: { display_name: cleanName }
  });

  if (error) {
    const message = String(error.message || '').toLowerCase();
    if (message.includes('already') || message.includes('exists')) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }
    throw new ApiError(400, 'VALIDATION_ERROR', error.message || 'Could not create account');
  }

  await supabase
    .from('profiles')
    .insert({ id: data.user.id, display_name: cleanName })
    .select('id')
    .maybeSingle();

  const { data: session, error: signInError } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: passwordInput
  });

  if (signInError || !session?.session) {
    throw new ApiError(500, 'INTERNAL', 'Account created but sign-in failed. Please sign in manually.');
  }

  return ok(res, {
    user: { id: data.user.id, email: cleanEmail, display_name: cleanName },
    access_token: session.session.access_token,
    refresh_token: session.session.refresh_token,
    expires_in: session.session.expires_in
  }, 201);
});
