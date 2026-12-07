import { withApi } from '../../../lib/handler.js';
import { ok, fail, ApiError } from '../../../lib/respond.js';
import { requireOwnedProject } from '../../../lib/auth.js';

export default withApi(async (req, res) => {
  const projectId = req.query.projectId;
  const { user, project, supabase } = await requireOwnedProject(req, projectId);

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const format = String((req.body && req.body.format) || req.query.format || 'html');

  const [{ data: sections }, { data: documents }] = await Promise.all([
    supabase
      .from('book_sections')
      .select('*')
      .eq('project_id', project.id)
      .order('position', { ascending: true }),
    supabase
      .from('book_documents')
      .select('*')
      .eq('project_id', project.id)
      .order('position', { ascending: true })
  ]);

  const TYPE_ORDER = {
    front_matter: 0,
    chapter: 1,
    part: 2,
    appendix: 3,
    back_matter: 4
  };
  const sectionById = new Map((sections || []).map((section) => [section.id, section]));
  const orderedDocs = (documents || [])
    .slice()
    .sort((a, b) => {
      const sa = sectionById.get(a.section_id);
      const sb = sectionById.get(b.section_id);
      const orderA = sa ? (TYPE_ORDER[sa.section_type] ?? 1) : 1;
      const orderB = sb ? (TYPE_ORDER[sb.section_type] ?? 1) : 1;
      if (orderA !== orderB) return orderA - orderB;
      const posA = sa ? (sa.position || 0) : 1000 + (a.position || 0);
      const posB = sb ? (sb.position || 0) : 1000 + (b.position || 0);
      if (posA !== posB) return posA - posB;
      return (a.position || 0) - (b.position || 0);
    })
    .map((doc) => ({
      id: doc.id,
      section_id: doc.section_id,
      title: doc.title,
      revision: doc.revision,
      word_count: doc.word_count,
      html: (doc.content_json && doc.content_json.html) || ''
    }));

  if (req.method === 'POST') {
    await supabase
      .from('export_jobs')
      .insert({
        project_id: project.id,
        format,
        status: 'completed',
        source_revision: project.revision,
        settings: {},
        completed_at: new Date().toISOString()
      });
  }

  return ok(res, {
    export: {
      format,
      project: {
        id: project.id,
        title: project.title,
        subtitle: project.subtitle,
        author_name: project.author_name,
        publisher: project.publisher || '',
        edition: project.edition || '',
        publication_year: project.publication_year || null,
        isbn: project.isbn || '',
        language: project.language,
        word_count: project.word_count
      },
      sections: sections || [],
      documents: orderedDocs,
      generated_at: new Date().toISOString()
    }
  });
});
