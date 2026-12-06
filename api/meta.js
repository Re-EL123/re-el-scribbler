import { withApi } from '../lib/handler.js';
import { ok, fail, ApiError } from '../lib/respond.js';
import { requireUser } from '../lib/auth.js';
import { serviceClient } from '../lib/supabase.js';

// Small, low-traffic endpoints are grouped here to stay within the Vercel
// Hobby plan's 12-serverless-function limit.
// GET  /api/meta?resource=recent   -> recently edited documents
// GET  /api/meta?resource=profile  -> current profile
// PATCH /api/meta?resource=profile -> update display name

async function recentDocuments(user, supabase) {
  const { data: projects, error: projectError } = await supabase
    .from('projects')
    .select('id, title, deleted_at')
    .eq('owner_id', user.id)
    .is('deleted_at', null);
  if (projectError) throw new ApiError(500, 'INTERNAL', projectError.message);

  const ids = (projects || []).map((project) => project.id);
  if (!ids.length) return { documents: [] };

  const { data: documents, error: docError } = await supabase
    .from('book_documents')
    .select('id, project_id, title, word_count, updated_at, revision')
    .in('project_id', ids)
    .order('updated_at', { ascending: false })
    .limit(50);
  if (docError) throw new ApiError(500, 'INTERNAL', docError.message);

  const byProject = new Map((projects || []).map((project) => [project.id, project.title]));
  return {
    documents: (documents || []).map((doc) => ({
      ...doc,
      project_title: byProject.get(doc.project_id) || 'Untitled book'
    }))
  };
}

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
  const resource = String(req.query.resource || '');
  const user = await requireUser(req);
  const supabase = serviceClient();

  if (resource === 'recent' && req.method === 'GET') {
    return ok(res, await recentDocuments(user, supabase));
  }

  if (resource === 'profile') {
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
  }

  res.setHeader('Allow', ['GET', 'PATCH']);
  return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Unknown or unsupported meta resource');
});
