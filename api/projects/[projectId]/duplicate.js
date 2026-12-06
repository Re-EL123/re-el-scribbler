import { withApi } from '../../../lib/handler.js';
import { ok, fail, ApiError } from '../../../lib/respond.js';
import { requireOwnedProject } from '../../../lib/auth.js';

export default withApi(async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const { user, project, supabase } = await requireOwnedProject(req, req.query.projectId);

  const { data: copy, error: projectError } = await supabase
    .from('projects')
    .insert({
      owner_id: user.id,
      title: `${String(project.title || 'Untitled').slice(0, 180)} (Copy)`,
      author_name: project.author_name,
      subtitle: project.subtitle,
      description: project.description,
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
});
