// Business logic shared by the web app (REST) and Claude (MCP).
// Every function takes the owner's userId and scopes every query by it,
// so neither the UI nor Claude can ever touch another company's data.
import { z } from 'zod';
import { q, one } from './db.js';

export const STAGES = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'];
export const JOB_STATUSES = ['draft', 'open', 'closed'];

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function slugify(s) {
  return (
    String(s)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_-]+/g, '-')
      .slice(0, 60) || 'item'
  );
}

const str = (max) => z.string().trim().max(max);
const list = (maxItems, maxLen) => z.array(z.string().trim().min(1).max(maxLen)).max(maxItems);

export const jobFields = {
  title: str(120).min(2),
  department: str(80).optional(),
  location: str(120).optional(),
  employment_type: str(40).optional(),
  salary_range: str(80).optional(),
  summary: str(400).optional(),
  description: str(8000).optional(),
  requirements: list(20, 300).optional(),
  nice_to_have: list(20, 300).optional(),
  screening_questions: list(8, 300).optional(),
  scoring_rubric: str(3000).optional(),
  status: z.enum(JOB_STATUSES).optional(),
};
export const jobCreateSchema = z.object(jobFields);
export const jobPatchSchema = z.object({ ...jobFields, title: jobFields.title.optional() });

export const applicationSchema = z.object({
  name: str(120).min(2),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: str(40).optional().default(''),
  location: str(120).optional().default(''),
  links: str(500).optional().default(''),
  resume_text: str(20000).min(50, 'Please paste at least a few lines of your resume'),
  answers: z.array(str(3000)).max(8).optional().default([]),
});

export const reviewSchema = z.object({
  score: z.number().int().min(0).max(100),
  summary: str(1500).min(5),
  strengths: list(8, 300).optional().default([]),
  concerns: list(8, 300).optional().default([]),
  stage: z.enum(STAGES).optional(),
});

export const applicantPatchSchema = z.object({
  stage: z.enum(STAGES).optional(),
  score: z.number().int().min(0).max(100).nullable().optional(),
  review_summary: str(1500).optional(),
  notes: str(5000).optional(),
});

export async function logActivity(userId, { jobId = null, applicantId = null, actor, action, detail = '' }) {
  await q(
    'INSERT INTO activity (user_id, job_id, applicant_id, actor, action, detail) VALUES ($1,$2,$3,$4,$5,$6)',
    [userId, jobId, applicantId, actor, action, String(detail).slice(0, 500)],
  );
}

async function uniqueJobSlug(userId, title, excludeId = null) {
  const base = slugify(title);
  let slug = base;
  for (let i = 2; ; i++) {
    const hit = await one('SELECT id FROM jobs WHERE user_id=$1 AND slug=$2 AND ($3::int IS NULL OR id<>$3)', [userId, slug, excludeId]);
    if (!hit) return slug;
    slug = `${base}-${i}`;
  }
}

const JOB_COLS = `j.id, j.title, j.slug, j.department, j.location, j.employment_type, j.salary_range, j.summary,
  j.description, j.requirements, j.nice_to_have, j.screening_questions, j.scoring_rubric, j.status,
  j.created_by, j.created_at, j.updated_at`;

const COUNTS = `
  (SELECT count(*)::int FROM applicants a WHERE a.job_id=j.id) AS applicant_count,
  (SELECT count(*)::int FROM applicants a WHERE a.job_id=j.id AND a.reviewed_at IS NULL) AS unreviewed_count,
  (SELECT count(*)::int FROM applicants a WHERE a.job_id=j.id AND a.stage IN ('shortlisted','interview','offer','hired')) AS advanced_count`;

export async function createJob(userId, input, actor) {
  const data = jobCreateSchema.parse(input);
  const slug = await uniqueJobSlug(userId, data.title);
  const job = await one(
    `INSERT INTO jobs (user_id, title, slug, department, location, employment_type, salary_range, summary, description,
       requirements, nice_to_have, screening_questions, scoring_rubric, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
    [
      userId, data.title, slug, data.department ?? '', data.location ?? '', data.employment_type ?? 'Full time',
      data.salary_range ?? '', data.summary ?? '', data.description ?? '',
      JSON.stringify(data.requirements ?? []), JSON.stringify(data.nice_to_have ?? []),
      JSON.stringify(data.screening_questions ?? []), data.scoring_rubric ?? '', data.status ?? 'draft', actor,
    ],
  );
  await logActivity(userId, { jobId: job.id, actor, action: 'created_job', detail: data.title });
  return getJob(userId, job.id);
}

export async function getJob(userId, jobId) {
  const job = await one(`SELECT ${JOB_COLS}, ${COUNTS} FROM jobs j WHERE j.user_id=$1 AND j.id=$2`, [userId, jobId]);
  if (!job) throw new AppError(404, `Job ${jobId} not found`);
  return job;
}

export async function listJobs(userId, status) {
  return q(
    `SELECT ${JOB_COLS}, ${COUNTS} FROM jobs j WHERE j.user_id=$1 AND ($2::text IS NULL OR j.status=$2)
     ORDER BY j.updated_at DESC`,
    [userId, status ?? null],
  );
}

export async function updateJob(userId, jobId, patch, actor) {
  const data = jobPatchSchema.parse(patch);
  const current = await getJob(userId, jobId);
  const merged = { ...current, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) };
  const slug = data.title && data.title !== current.title ? await uniqueJobSlug(userId, data.title, jobId) : current.slug;
  await q(
    `UPDATE jobs SET title=$3, slug=$4, department=$5, location=$6, employment_type=$7, salary_range=$8, summary=$9,
       description=$10, requirements=$11, nice_to_have=$12, screening_questions=$13, scoring_rubric=$14, status=$15,
       updated_at=now()
     WHERE user_id=$1 AND id=$2`,
    [
      userId, jobId, merged.title, slug, merged.department, merged.location, merged.employment_type, merged.salary_range,
      merged.summary, merged.description, JSON.stringify(merged.requirements), JSON.stringify(merged.nice_to_have),
      JSON.stringify(merged.screening_questions), merged.scoring_rubric, merged.status,
    ],
  );
  const changed = Object.keys(data).filter((k) => data[k] !== undefined);
  const action = changed.length === 1 && changed[0] === 'status' ? `job_${data.status}` : 'updated_job';
  await logActivity(userId, { jobId, actor, action, detail: `${merged.title}: ${changed.join(', ')}` });
  return getJob(userId, jobId);
}

export async function deleteJob(userId, jobId) {
  const job = await getJob(userId, jobId);
  await q('DELETE FROM jobs WHERE user_id=$1 AND id=$2', [userId, jobId]);
  return { deleted: true, title: job.title };
}

const APP_COLS = `a.id, a.job_id, j.title AS job_title, a.name, a.email, a.phone, a.location, a.links, a.resume_text,
  a.answers, a.stage, a.score, a.review_summary, a.strengths, a.concerns, a.reviewed_by, a.reviewed_at, a.notes,
  a.created_at, a.updated_at`;

export async function listApplicants(userId, { jobId, stage, unreviewedOnly, limit = 200, includeResume = true } = {}) {
  const rows = await q(
    `SELECT ${APP_COLS}, j.screening_questions FROM applicants a JOIN jobs j ON j.id=a.job_id
     WHERE a.user_id=$1 AND ($2::int IS NULL OR a.job_id=$2) AND ($3::text IS NULL OR a.stage=$3)
       AND ($4::boolean IS FALSE OR a.reviewed_at IS NULL)
     ORDER BY a.score DESC NULLS LAST, a.created_at DESC LIMIT $5`,
    [userId, jobId ?? null, stage ?? null, !!unreviewedOnly, Math.min(limit, 500)],
  );
  return rows.map((r) => {
    const { screening_questions, ...rest } = r;
    const qa = (screening_questions || []).map((question, i) => ({ question, answer: r.answers?.[i] ?? '' }));
    const out = { ...rest, screening_answers: qa };
    delete out.answers;
    if (!includeResume) delete out.resume_text;
    return out;
  });
}

export async function getApplicant(userId, id) {
  const [row] = await listApplicantsById(userId, id);
  if (!row) throw new AppError(404, `Applicant ${id} not found`);
  return row;
}

async function listApplicantsById(userId, id) {
  const rows = await q(
    `SELECT ${APP_COLS}, j.screening_questions FROM applicants a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=$1 AND a.id=$2`,
    [userId, id],
  );
  return rows.map((r) => {
    const { screening_questions, answers, ...rest } = r;
    return { ...rest, screening_answers: (screening_questions || []).map((question, i) => ({ question, answer: answers?.[i] ?? '' })) };
  });
}

export async function recordReview(userId, id, input, actor) {
  const data = reviewSchema.parse(input);
  const app = await getApplicant(userId, id);
  await q(
    `UPDATE applicants SET score=$3, review_summary=$4, strengths=$5, concerns=$6, reviewed_by=$7, reviewed_at=now(),
       stage=COALESCE($8, stage), updated_at=now() WHERE user_id=$1 AND id=$2`,
    [userId, id, data.score, data.summary, JSON.stringify(data.strengths), JSON.stringify(data.concerns), actor, data.stage ?? null],
  );
  await logActivity(userId, {
    jobId: app.job_id, applicantId: id, actor, action: 'reviewed_applicant',
    detail: `${app.name} scored ${data.score}${data.stage ? `, moved to ${data.stage}` : ''}`,
  });
  return getApplicant(userId, id);
}

export async function moveApplicants(userId, ids, stage, note, actor) {
  if (!STAGES.includes(stage)) throw new AppError(400, `Unknown stage ${stage}`);
  const moved = [];
  for (const id of ids) {
    const app = await getApplicant(userId, id);
    await q(
      `UPDATE applicants SET stage=$3, notes=CASE WHEN $4::text = '' THEN notes ELSE trim(both E'\n' from notes || E'\n' || $4) END,
         updated_at=now() WHERE user_id=$1 AND id=$2`,
      [userId, id, stage, note ? `[${actor}] ${note}` : ''],
    );
    await logActivity(userId, { jobId: app.job_id, applicantId: id, actor, action: 'moved_applicant', detail: `${app.name}: ${app.stage} → ${stage}` });
    moved.push({ id, name: app.name, from: app.stage, to: stage });
  }
  return moved;
}

export async function updateApplicant(userId, id, patch, actor) {
  const data = applicantPatchSchema.parse(patch);
  const app = await getApplicant(userId, id);
  await q(
    `UPDATE applicants SET stage=COALESCE($3, stage), score=CASE WHEN $4::boolean THEN $5::int ELSE score END,
       review_summary=COALESCE($6, review_summary), notes=COALESCE($7, notes), updated_at=now()
     WHERE user_id=$1 AND id=$2`,
    [userId, id, data.stage ?? null, data.score !== undefined, data.score ?? null, data.review_summary ?? null, data.notes ?? null],
  );
  const parts = [];
  if (data.stage && data.stage !== app.stage) parts.push(`${app.stage} → ${data.stage}`);
  if (data.score !== undefined && data.score !== app.score) parts.push(`score ${app.score ?? 'none'} → ${data.score ?? 'none'}`);
  if (data.notes !== undefined && data.notes !== app.notes) parts.push('notes');
  if (data.review_summary !== undefined && data.review_summary !== app.review_summary) parts.push('summary');
  if (parts.length) await logActivity(userId, { jobId: app.job_id, applicantId: id, actor, action: 'edited_applicant', detail: `${app.name}: ${parts.join(', ')}` });
  return getApplicant(userId, id);
}

export async function pipelineReport(userId, jobId) {
  const jobs = jobId ? [await getJob(userId, jobId)] : await listJobs(userId);
  const out = [];
  for (const j of jobs) {
    const stages = await q(
      `SELECT stage, count(*)::int AS n FROM applicants WHERE user_id=$1 AND job_id=$2 GROUP BY stage`,
      [userId, j.id],
    );
    const stats = await one(
      `SELECT round(avg(score))::int AS avg_score, max(score) AS top_score,
         count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new_this_week
       FROM applicants WHERE user_id=$1 AND job_id=$2`,
      [userId, j.id],
    );
    const top = await q(
      `SELECT id, name, score, stage FROM applicants WHERE user_id=$1 AND job_id=$2 AND score IS NOT NULL
       ORDER BY score DESC LIMIT 3`,
      [userId, j.id],
    );
    out.push({
      job_id: j.id, title: j.title, status: j.status, total: j.applicant_count, unreviewed: j.unreviewed_count,
      by_stage: Object.fromEntries(STAGES.map((s) => [s, stages.find((x) => x.stage === s)?.n ?? 0])),
      avg_score: stats.avg_score, top_score: stats.top_score, new_this_week: stats.new_this_week, top_candidates: top,
    });
  }
  return out;
}

export async function recentActivity(userId, limit = 30, jobId = null) {
  return q(
    `SELECT ac.id, ac.actor, ac.action, ac.detail, ac.created_at, ac.job_id, ac.applicant_id
     FROM activity ac WHERE ac.user_id=$1 AND ($2::int IS NULL OR ac.job_id=$2) ORDER BY ac.created_at DESC, ac.id DESC LIMIT $3`,
    [userId, jobId, limit],
  );
}

// ---------- Public careers site (no login) ----------

export async function getCompany(slug) {
  const c = await one('SELECT id, company_name, company_slug, company_blurb FROM users WHERE company_slug=$1', [slug]);
  if (!c) throw new AppError(404, 'Company not found');
  return c;
}

export async function publicJobs(companySlug) {
  const c = await getCompany(companySlug);
  const jobs = await q(
    `SELECT slug, title, department, location, employment_type, salary_range, summary, updated_at
     FROM jobs WHERE user_id=$1 AND status='open' ORDER BY updated_at DESC`,
    [c.id],
  );
  return { company: { name: c.company_name, slug: c.company_slug, blurb: c.company_blurb }, jobs };
}

export async function publicJob(companySlug, jobSlug) {
  const c = await getCompany(companySlug);
  const job = await one(
    `SELECT id, slug, title, department, location, employment_type, salary_range, summary, description, requirements,
       nice_to_have, screening_questions, status FROM jobs WHERE user_id=$1 AND slug=$2 AND status <> 'draft'`,
    [c.id, jobSlug],
  );
  if (!job) throw new AppError(404, 'This role is not published');
  return { company: { name: c.company_name, slug: c.company_slug }, job };
}

export async function submitApplication(companySlug, jobSlug, input) {
  const { company, job } = await publicJob(companySlug, jobSlug);
  if (job.status !== 'open') throw new AppError(410, 'This role is no longer accepting applications');
  const data = applicationSchema.parse(input);
  const c = await getCompany(companySlug);
  const exists = await one('SELECT id FROM applicants WHERE job_id=$1 AND email=$2', [job.id, data.email]);
  if (exists) throw new AppError(409, 'You have already applied for this role with this email');
  const answers = (job.screening_questions || []).map((_, i) => data.answers[i] ?? '');
  const row = await one(
    `INSERT INTO applicants (job_id, user_id, name, email, phone, location, links, resume_text, answers)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [job.id, c.id, data.name, data.email, data.phone, data.location, data.links, data.resume_text, JSON.stringify(answers)],
  );
  await logActivity(c.id, { jobId: job.id, applicantId: row.id, actor: 'candidate', action: 'applied', detail: `${data.name} applied for ${job.title}` });
  return { ok: true, company: company.name, job: job.title };
}
