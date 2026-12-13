// The MCP server: the plug between the customer's own Claude and Shortlist.
// Claude does all reading, writing and judging. These tools only store, fetch and change data.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { ZodError } from 'zod';
import * as svc from './services.js';
import { userFromMcpToken } from './auth.js';

const INSTRUCTIONS = `Shortlist is the user's hiring desk. Use these tools to create and publish job posts,
read applications that real candidates submitted on the live careers page, record your review of each applicant,
and move candidates through the pipeline (applied, screening, shortlisted, interview, offer, hired, rejected).
When reviewing, read the resume and screening answers, judge them against the job's requirements and scoring rubric,
then call save_applicant_review once per applicant with an honest 0 to 100 score and specific reasons.
Always share the links the tools return so the user can open the result in Shortlist.`;

function ok(summary, data) {
  return { content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }] };
}

function fail(err) {
  let msg = err.message || 'Something went wrong';
  if (err instanceof ZodError) msg = 'Invalid input: ' + err.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ');
  else if (!(err instanceof svc.AppError)) {
    console.error('[mcp] tool error', err);
    msg = 'Internal error while running this tool';
  }
  return { isError: true, content: [{ type: 'text', text: msg }] };
}

const wrap = (fn) => async (args) => {
  try {
    return await fn(args);
  } catch (err) {
    return fail(err);
  }
};

const jobArgs = {
  title: z.string().describe('Job title, e.g. "Backend Engineering Intern"'),
  department: z.string().optional().describe('Team or department'),
  location: z.string().optional().describe('City and work mode, e.g. "Bengaluru, hybrid" or "Remote, India"'),
  employment_type: z.string().optional().describe('Full time, Part time, Internship, Contract'),
  salary_range: z.string().optional().describe('Pay range shown to candidates, e.g. "₹40k to ₹50k per month"'),
  summary: z.string().optional().describe('One or two sentence pitch shown in job listings'),
  description: z.string().optional().describe('Full job description in Markdown: about the role, what you will do, about us'),
  requirements: z.array(z.string()).optional().describe('Must have requirements, one per item'),
  nice_to_have: z.array(z.string()).optional().describe('Nice to have skills, one per item'),
  screening_questions: z.array(z.string()).optional().describe('Up to 8 questions every applicant must answer on the apply form'),
  scoring_rubric: z.string().optional().describe('Private rubric for reviewing applicants (never shown to candidates)'),
};

export function buildMcpServer(user, baseUrl) {
  const uid = user.id;
  const links = (job) => ({
    edit_in_shortlist: `${baseUrl}/app/jobs/${job.id}`,
    public_apply_page: job.status === 'draft' ? null : `${baseUrl}/careers/${user.company_slug}/${job.slug}`,
  });
  const appLink = (a) => `${baseUrl}/app/jobs/${a.job_id}?applicant=${a.id}`;

  const server = new McpServer({ name: 'shortlist', version: '1.0.0' }, { instructions: INSTRUCTIONS });

  server.registerTool(
    'get_workspace',
    {
      title: 'Get workspace overview',
      description: 'Shows the company this Shortlist workspace belongs to, its public careers page and a count of jobs and applicants. Call this first if unsure what exists.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    wrap(async () => {
      const jobs = await svc.listJobs(uid);
      return ok(`Workspace for ${user.company_name}.`, {
        company: user.company_name,
        careers_page: `${baseUrl}/careers/${user.company_slug}`,
        dashboard: `${baseUrl}/app`,
        jobs: jobs.map((j) => ({ job_id: j.id, title: j.title, status: j.status, applicants: j.applicant_count, unreviewed: j.unreviewed_count })),
      });
    }),
  );

  server.registerTool(
    'create_job_post',
    {
      title: 'Create job post',
      description: 'Creates a job post in Shortlist. Write a complete, specific post (description in Markdown, requirements, screening questions, and a private scoring rubric). Set publish=true to open it on the live careers page immediately; otherwise it is saved as a draft the user can edit and publish.',
      inputSchema: { ...jobArgs, publish: z.boolean().optional().describe('true opens the role for applications now') },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    wrap(async ({ publish, ...fields }) => {
      const job = await svc.createJob(uid, { ...fields, status: publish ? 'open' : 'draft' }, 'claude');
      return ok(`Created "${job.title}" as ${job.status}.`, { job_id: job.id, status: job.status, ...links(job) });
    }),
  );

  server.registerTool(
    'list_jobs',
    {
      title: 'List jobs',
      description: 'Lists job posts with applicant counts. Optionally filter by status.',
      inputSchema: { status: z.enum(svc.JOB_STATUSES).optional() },
      annotations: { readOnlyHint: true },
    },
    wrap(async ({ status }) => {
      const jobs = await svc.listJobs(uid, status);
      return ok(`${jobs.length} job(s).`, jobs.map((j) => ({
        job_id: j.id, title: j.title, status: j.status, location: j.location, applicants: j.applicant_count,
        unreviewed: j.unreviewed_count, advanced: j.advanced_count, ...links(j),
      })));
    }),
  );

  server.registerTool(
    'get_job',
    {
      title: 'Get job',
      description: 'Returns the full job post including requirements, screening questions and the private scoring rubric. Read this before reviewing applicants for the job.',
      inputSchema: { job_id: z.number().int() },
      annotations: { readOnlyHint: true },
    },
    wrap(async ({ job_id }) => {
      const job = await svc.getJob(uid, job_id);
      return ok(`Job "${job.title}".`, { ...job, ...links(job) });
    }),
  );

  server.registerTool(
    'update_job_post',
    {
      title: 'Update job post',
      description: 'Changes any fields of an existing job post. Only the fields you pass are changed. Lists replace the old list.',
      inputSchema: { job_id: z.number().int(), ...Object.fromEntries(Object.entries(jobArgs).map(([k, v]) => [k, v.optional()])) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    wrap(async ({ job_id, ...patch }) => {
      const job = await svc.updateJob(uid, job_id, patch, 'claude');
      return ok(`Updated "${job.title}".`, { job_id: job.id, status: job.status, ...links(job) });
    }),
  );

  server.registerTool(
    'set_job_status',
    {
      title: 'Publish, close or unpublish a job',
      description: 'open = live on the careers page and accepting applications; closed = visible but not accepting; draft = hidden.',
      inputSchema: { job_id: z.number().int(), status: z.enum(svc.JOB_STATUSES) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    wrap(async ({ job_id, status }) => {
      const job = await svc.updateJob(uid, job_id, { status }, 'claude');
      return ok(`"${job.title}" is now ${job.status}.`, { job_id: job.id, status: job.status, ...links(job) });
    }),
  );

  server.registerTool(
    'list_applicants',
    {
      title: 'List applicants',
      description: 'Returns applicants who applied on the live careers page, including resume text and screening answers so you can review them. Use unreviewed_only=true to fetch only people you have not scored yet. Sorted by score, then newest.',
      inputSchema: {
        job_id: z.number().int().optional().describe('Limit to one job'),
        stage: z.enum(svc.STAGES).optional(),
        unreviewed_only: z.boolean().optional(),
        include_resume: z.boolean().optional().describe('Default true. Set false for a compact list.'),
        limit: z.number().int().min(1).max(100).optional().describe('Default 25'),
      },
      annotations: { readOnlyHint: true },
    },
    wrap(async ({ job_id, stage, unreviewed_only, include_resume = true, limit = 25 }) => {
      const rows = await svc.listApplicants(uid, { jobId: job_id, stage, unreviewedOnly: unreviewed_only, includeResume: include_resume, limit });
      return ok(`${rows.length} applicant(s).`, rows.map((a) => ({ applicant_id: a.id, ...a, id: undefined, open_in_shortlist: appLink(a) })));
    }),
  );

  server.registerTool(
    'get_applicant',
    {
      title: 'Get applicant',
      description: 'Returns one applicant with full resume text, screening answers, current stage, score, review and notes.',
      inputSchema: { applicant_id: z.number().int() },
      annotations: { readOnlyHint: true },
    },
    wrap(async ({ applicant_id }) => {
      const a = await svc.getApplicant(uid, applicant_id);
      return ok(`Applicant ${a.name}.`, { ...a, open_in_shortlist: appLink(a) });
    }),
  );

  server.registerTool(
    'save_applicant_review',
    {
      title: 'Save your review of an applicant',
      description: 'Stores your assessment of one applicant in Shortlist: a 0 to 100 fit score, a short summary, specific strengths and concerns grounded in their resume and answers, and optionally a new stage (e.g. shortlisted or rejected). The hiring team sees this in the app and can override it.',
      inputSchema: {
        applicant_id: z.number().int(),
        score: z.number().int().min(0).max(100).describe('Fit for this specific role, 0 to 100'),
        summary: z.string().describe('Two or three sentences a busy founder can act on'),
        strengths: z.array(z.string()).optional(),
        concerns: z.array(z.string()).optional(),
        move_to_stage: z.enum(svc.STAGES).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    wrap(async ({ applicant_id, move_to_stage, ...review }) => {
      const a = await svc.recordReview(uid, applicant_id, { ...review, stage: move_to_stage }, 'claude');
      return ok(`Saved review for ${a.name}: ${a.score}/100, stage ${a.stage}.`, { applicant_id: a.id, score: a.score, stage: a.stage, open_in_shortlist: appLink(a) });
    }),
  );

  server.registerTool(
    'move_applicants',
    {
      title: 'Move applicants to a stage',
      description: 'Moves one or more applicants to a pipeline stage, with an optional note explaining why.',
      inputSchema: {
        applicant_ids: z.array(z.number().int()).min(1).max(100),
        stage: z.enum(svc.STAGES),
        note: z.string().max(500).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    wrap(async ({ applicant_ids, stage, note }) => {
      const moved = await svc.moveApplicants(uid, applicant_ids, stage, note, 'claude');
      return ok(`Moved ${moved.length} applicant(s) to ${stage}.`, moved);
    }),
  );

  server.registerTool(
    'add_applicant_note',
    {
      title: 'Add a note to an applicant',
      description: 'Appends a note (for example interview questions to ask, or a reference check) to an applicant record.',
      inputSchema: { applicant_id: z.number().int(), note: z.string().min(1).max(2000) },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrap(async ({ applicant_id, note }) => {
      const a = await svc.getApplicant(uid, applicant_id);
      const notes = [a.notes, `[claude] ${note}`].filter(Boolean).join('\n');
      const updated = await svc.updateApplicant(uid, applicant_id, { notes }, 'claude');
      return ok(`Note added to ${updated.name}.`, { applicant_id: updated.id, open_in_shortlist: appLink(updated) });
    }),
  );

  server.registerTool(
    'pipeline_report',
    {
      title: 'Pipeline report',
      description: 'Live numbers from Shortlist: applicants per stage, how many are unreviewed, average and top scores, new this week and top candidates, per job.',
      inputSchema: { job_id: z.number().int().optional() },
      annotations: { readOnlyHint: true },
    },
    wrap(async ({ job_id }) => {
      const report = await svc.pipelineReport(uid, job_id);
      return ok(`Pipeline for ${report.length} job(s).`, report);
    }),
  );

  return server;
}

// Stateless Streamable HTTP: a fresh server and transport per request, scoped to the token's owner.
export async function handleMcp(req, res) {
  const token = req.params.token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = await userFromMcpToken(token);
  if (!user) {
    res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Invalid or revoked Shortlist connection link' }, id: null });
    return;
  }
  const baseUrl = process.env.PUBLIC_URL?.replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`;
  const server = buildMcpServer(user, baseUrl);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
