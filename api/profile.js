import { withApi } from '../lib/handler.js';
import { ok, fail, ApiError } from '../lib/respond.js';
import { requireUser } from '../lib/auth.js';
import { serviceClient } from '../lib/supabase.js';

function profileResponse(user, displayName) {
  return {
    profile: {
      id: user.id,
      email: user.email || '',
      display_name: displayName || user.email?.split('@')[0] || 'Writer'
    }
  };
}

export default withApi(async (req, res) => {
  const user = await requireUser(req);
  const supabase = serviceClient();

  if (req.method === 'GET') {
    const { data } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .maybeSingle();
    return ok(res, profileResponse(user, data?.display_name));
  }

  if (req.method === 'PATCH') {
    const name = String(req.body?.display_name || '').trim();
    if (!name) throw new ApiError(400, 'VALIDATION_ERROR', 'Display name is required');
    if (name.length > 80) throw new ApiError(400, 'VALIDATION_ERROR', 'Display name must be 80 characters or fewer');

    const { error } = await supabase
      .from('profiles')
      .upsert({ id: user.id, display_name: name })
      .select('id')
      .maybeSingle();
    if (error) throw new ApiError(500, 'INTERNAL', error.message);

    await supabase.auth.admin
      .updateUserById(user.id, { user_metadata: { display_name: name } })
      .catch(() => {});

    return ok(res, profileResponse(user, name));
  }

  res.setHeader('Allow', ['GET', 'PATCH']);
  return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
});
