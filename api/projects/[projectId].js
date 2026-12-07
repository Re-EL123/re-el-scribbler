import { withApi } from '../../lib/handler.js';
import { ok, fail, ApiError } from '../../lib/respond.js';
import { requireOwnedProject } from '../../lib/auth.js';
import { serviceClient } from '../../lib/supabase.js';

export default withApi(async (req, res) => {
  const projectId = req.query.projectId;
  const body = ['PATCH', 'POST'].includes(req.method) ? req.body || {} : {};
  const trashAction = body.restore === true || req.query.permanent === 'true';
  const { user, project, supabase } = await requireOwnedProject(req, projectId, {
    includeDeleted: trashAction
  });

  if (req.method === 'POST' && req.query.duplicate === 'true') {
    const { data: copy, error: projectError } = await supabase
      .from('projects')
      .insert({
        owner_id: user.id,
        title: `${String(project.title || 'Untitled').slice(0, 180)} (Copy)`,
        author_name: project.author_name,
        subtitle: project.subtitle,
        description: project.description,
        publisher: project.publisher,
        edition: project.edition,
        publication_year: project.publication_year,
        isbn: project.isbn,
        language: project.language,
        category: project.category,
        status: 'in_progress',
        target_word_count: project.target_word_count,
        word_count: project.word_count,
        settings: project.settings
      })
      .select('*')
      .single();
    if (projectError) throw new ApiError(500, 'INTERNAL', projectError.message);

    const { data: sections } = await supabase
      .from('book_sections')
      .select('*')
      .eq('project_id', project.id)
      .order('position', { ascending: true });
    const sectionIds = new Map();
    const newSections = [];
    for (const section of sections || []) {
      const { data, error } = await supabase
        .from('book_sections')
        .insert({
          project_id: copy.id,
          parent_id: sectionIds.get(section.parent_id) || null,
          title: section.title,
          section_type: section.section_type,
          position: section.position,
          numbering_settings: section.numbering_settings
        })
        .select('*')
        .single();
      if (error) throw new ApiError(500, 'INTERNAL', error.message);
      sectionIds.set(section.id, data.id);
      newSections.push(data);
    }

    const { data: documents } = await supabase
      .from('book_documents')
      .select('*')
      .eq('project_id', project.id)
      .order('position', { ascending: true });
    const newDocuments = [];
    for (const doc of documents || []) {
      const { data, error } = await supabase
        .from('book_documents')
        .insert({
          project_id: copy.id,
          section_id: sectionIds.get(doc.section_id) || null,
          title: doc.title,
          document_type: doc.document_type,
          content_json: doc.content_json,
          layout_json: doc.layout_json,
          revision: 1,
          word_count: doc.word_count,
          position: doc.position
        })
        .select('id, section_id, title, word_count, position')
        .single();
      if (error) throw new ApiError(500, 'INTERNAL', error.message);
      newDocuments.push(data);
    }

    return ok(res, { project: copy, structure: { sections: newSections, documents: newDocuments } }, 201);
  }

  if (req.method === 'GET') {
    const [{ data: sections }, { data: documents }] = await Promise.all([
      supabase
        .from('book_sections')
        .select('*')
        .eq('project_id', project.id)
        .order('position', { ascending: true }),
      supabase
        .from('book_documents')
        .select('id, section_id, title, document_type, revision, word_count, position, updated_at')
        .eq('project_id', project.id)
        .order('position', { ascending: true })
    ]);

    return ok(res, {
      project,
      structure: {
        sections: sections || [],
        documents: documents || []
      }
    });
  }

  if (req.method === 'PATCH') {
    if (body.restore === true) {
      const { error } = await supabase
        .from('projects')
        .update({ deleted_at: null })
        .eq('id', project.id)
        .eq('owner_id', user.id);
      if (error) throw new ApiError(500, 'INTERNAL', error.message);
      return ok(res, { project: { ...project, deleted_at: null } });
    }
    const updates = {};
    if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim().slice(0, 200);
    if (typeof body.subtitle === 'string') updates.subtitle = body.subtitle.trim().slice(0, 200);
    if (typeof body.author_name === 'string' && body.author_name.trim()) updates.author_name = body.author_name.trim().slice(0, 120);
    if (typeof body.description === 'string') updates.description = body.description.trim().slice(0, 2000);
    if (body.publisher === null || typeof body.publisher === 'string') updates.publisher = body.publisher ? body.publisher.trim().slice(0, 120) : null;
    if (body.edition === null || typeof body.edition === 'string') updates.edition = body.edition ? body.edition.trim().slice(0, 50) : null;
    if (body.publication_year === null) updates.publication_year = null;
    else if (Number.isInteger(body.publication_year) && body.publication_year >= 1000 && body.publication_year <= 9999) updates.publication_year = body.publication_year;
    if (body.isbn === null || typeof body.isbn === 'string') updates.isbn = body.isbn ? body.isbn.trim().slice(0, 20) : null;
    if (typeof body.status === 'string') updates.status = body.status;
    if (typeof body.target_word_count === 'number') updates.target_word_count = Math.max(0, body.target_word_count);
    if (body.settings && typeof body.settings === 'object') updates.settings = body.settings;

    if (Object.keys(updates).length === 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'No valid fields to update');
    }

    const { data, error } = await supabase
      .from('projects')
      .update(updates)
      .eq('id', project.id)
      .eq('owner_id', user.id)
      .select('*')
      .single();

    if (error) throw new ApiError(500, 'INTERNAL', error.message);
    return ok(res, { project: data });
  }

  if (req.method === 'DELETE') {
    if (req.query.permanent === 'true') {
      await Promise.all([
        supabase.from('book_documents').delete().eq('project_id', project.id),
        supabase.from('book_sections').delete().eq('project_id', project.id),
        supabase.from('project_assets').delete().eq('project_id', project.id)
      ]);
      const { error: deleteError } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id)
        .eq('owner_id', user.id);
      if (deleteError) throw new ApiError(500, 'INTERNAL', deleteError.message);
      return ok(res, { deleted: true, permanent: true });
    }

    const { error } = await supabase
      .from('projects')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', project.id)
      .eq('owner_id', user.id);

    if (error) throw new ApiError(500, 'INTERNAL', error.message);
    return ok(res, { deleted: true });
  }

  res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
  return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
});
