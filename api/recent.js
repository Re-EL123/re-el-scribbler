import { withApi } from '../lib/handler.js';
import { ok, fail, ApiError } from '../lib/respond.js';
import { requireUser } from '../lib/auth.js';
import { serviceClient } from '../lib/supabase.js';

export default withApi(async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const user = await requireUser(req);
  const supabase = serviceClient();
  const { data: projects, error: projectError } = await supabase
    .from('projects')
    .select('id, title, deleted_at')
    .eq('owner_id', user.id)
    .is('deleted_at', null);
  if (projectError) throw new ApiError(500, 'INTERNAL', projectError.message);

  const ids = (projects || []).map((project) => project.id);
  if (!ids.length) return ok(res, { documents: [] });

  const { data: documents, error: docError } = await supabase
    .from('book_documents')
    .select('id, project_id, title, word_count, updated_at, revision')
    .in('project_id', ids)
    .order('updated_at', { ascending: false })
    .limit(50);
  if (docError) throw new ApiError(500, 'INTERNAL', docError.message);

  const byProject = new Map((projects || []).map((project) => [project.id, project.title]));
  return ok(res, {
    documents: (documents || []).map((doc) => ({
      ...doc,
      project_title: byProject.get(doc.project_id) || 'Untitled book'
    }))
  });
});
