import { withApi } from '../../../lib/handler.js';
import { ok, fail, ApiError } from '../../../lib/respond.js';
import { requireOwnedProject } from '../../../lib/auth.js';

export default withApi(async (req, res) => {
  const projectId = req.query.projectId;
  const { user, project, supabase } = await requireOwnedProject(req, projectId);

  if (req.method === 'GET') {
    let query = supabase
      .from('project_revisions')
      .select('id, document_id, revision, label, created_by, created_at, snapshot')
      .eq('project_id', project.id)
      .order('created_at', { ascending: false })
      .limit(100);
    if (req.query.document_id) query = query.eq('document_id', req.query.document_id);
    const { data, error } = await query;
    if (error) throw new ApiError(500, 'INTERNAL', error.message);
    return ok(res, { revisions: data || [] });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const docId = body.document_id;
    if (!docId) throw new ApiError(400, 'VALIDATION_ERROR', 'Document id is required');

    const { data: doc, error: docError } = await supabase
      .from('book_documents')
      .select('id, revision, content_json')
      .eq('id', docId)
      .eq('project_id', project.id)
      .maybeSingle();
    if (docError) throw new ApiError(500, 'INTERNAL', docError.message);
    if (!doc) throw new ApiError(404, 'NOT_FOUND', 'Document not found');

    const { data, error } = await supabase
      .from('project_revisions')
      .insert({
        project_id: project.id,
        document_id: docId,
        revision: doc.revision,
        snapshot: doc.content_json,
        label: body.label ? String(body.label).slice(0, 120) : null,
        created_by: user.id
      })
      .select('id, document_id, revision, label, created_at')
      .single();

    if (error) throw new ApiError(500, 'INTERNAL', error.message);
    return ok(res, { revision: data }, 201);
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const revisionId = body.id;
    if (!revisionId || !body.restore) throw new ApiError(400, 'VALIDATION_ERROR', 'Revision id and restore are required');

    const { data: version, error: versionError } = await supabase
      .from('project_revisions')
      .select('id, document_id, revision, snapshot, label')
      .eq('id', revisionId)
      .eq('project_id', project.id)
      .maybeSingle();
    if (versionError) throw new ApiError(500, 'INTERNAL', versionError.message);
    if (!version) throw new ApiError(404, 'NOT_FOUND', 'Revision not found');
    if (!version.document_id) throw new ApiError(400, 'VALIDATION_ERROR', 'Revision has no document');

    const { data: doc, error: docError } = await supabase
      .from('book_documents')
      .select('id, revision, content_json')
      .eq('id', version.document_id)
      .eq('project_id', project.id)
      .maybeSingle();
    if (docError) throw new ApiError(500, 'INTERNAL', docError.message);
    if (!doc) throw new ApiError(404, 'NOT_FOUND', 'Document not found');

    const { error: backupError } = await supabase.from('project_revisions').insert({
      project_id: project.id,
      document_id: doc.id,
      revision: doc.revision,
      snapshot: doc.content_json || {},
      label: body.backup_label ? String(body.backup_label).slice(0, 120) : 'Before restore',
      created_by: user.id
    });
    if (backupError) throw new ApiError(500, 'INTERNAL', backupError.message);

    const snapshot = version.snapshot || {};
    // Support snapshots created by older versions as well as full document snapshots.
    const contentJson = snapshot.content_json || snapshot;
    const { data, error } = await supabase
      .from('book_documents')
      .update({ content_json: contentJson, revision: doc.revision + 1, updated_at: new Date().toISOString() })
      .eq('id', doc.id)
      .eq('project_id', project.id)
      .select('id, document_id, revision, title, updated_at')
      .single();
    if (error) throw new ApiError(500, 'INTERNAL', error.message);
    return ok(res, { restored: true, document: data });
  }

  res.setHeader('Allow', ['GET', 'POST', 'PATCH']);
  return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
});
