import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import { initDb } from './db.js';
import * as svc from './services.js';
import * as auth from './auth.js';
import { handleMcp } from './mcp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const limiter = (max, windowMin = 15) => rateLimit({ windowMs: windowMin * 60_000, max, standardHeaders: true, legacyHeaders: false });

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// ---------- MCP (Claude) ----------
// Each customer gets a private connection link: /mcp/<token>. The token identifies the workspace.
app.post('/mcp/:token', limiter(600), ah(handleMcp));
app.post('/mcp', limiter(600), ah(handleMcp)); // Authorization: Bearer <token> for clients that support headers
app.all(['/mcp', '/mcp/:token'], (_req, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed. This server is stateless; use POST.' }, id: null }));

// ---------- Auth ----------
const authLimiter = limiter(30);
app.post('/api/auth/register', authLimiter, ah(async (req, res) => {
  const user = await auth.createUser(req.body);
  auth.setSession(res, user.id);
  res.status(201).json({ user });
}));
app.post('/api/auth/login', authLimiter, ah(async (req, res) => {
  const user = await auth.login(req.body);
  auth.setSession(res, user.id);
  res.json({ user });
}));
app.post('/api/auth/logout', (_req, res) => {
  auth.clearSession(res);
  res.json({ ok: true });
});

// ---------- Private app API (cookie session) ----------
const api = express.Router();
api.use(auth.requireUser);
api.get('/me', ah(async (req, res) => res.json({ user: await auth.getMe(req.userId) })));
api.patch('/me', ah(async (req, res) => res.json({ user: await auth.updateCompany(req.userId, req.body) })));
api.post('/me/rotate-token', ah(async (req, res) => res.json({ user: await auth.rotateMcpToken(req.userId) })));

api.get('/jobs', ah(async (req, res) => res.json({ jobs: await svc.listJobs(req.userId, req.query.status || undefined) })));
api.post('/jobs', ah(async (req, res) => res.status(201).json({ job: await svc.createJob(req.userId, req.body, 'you') })));
api.get('/jobs/:id', ah(async (req, res) => res.json({ job: await svc.getJob(req.userId, Number(req.params.id)) })));
api.patch('/jobs/:id', ah(async (req, res) => res.json({ job: await svc.updateJob(req.userId, Number(req.params.id), req.body, 'you') })));
api.delete('/jobs/:id', ah(async (req, res) => res.json(await svc.deleteJob(req.userId, Number(req.params.id)))));

api.get('/applicants', ah(async (req, res) => {
  const { job_id, stage, unreviewed } = req.query;
  res.json({ applicants: await svc.listApplicants(req.userId, { jobId: job_id ? Number(job_id) : undefined, stage: stage || undefined, unreviewedOnly: unreviewed === '1' }) });
}));
api.get('/applicants/:id', ah(async (req, res) => res.json({ applicant: await svc.getApplicant(req.userId, Number(req.params.id)) })));
api.patch('/applicants/:id', ah(async (req, res) => res.json({ applicant: await svc.updateApplicant(req.userId, Number(req.params.id), req.body, 'you') })));

api.get('/report', ah(async (req, res) => res.json({ report: await svc.pipelineReport(req.userId, req.query.job_id ? Number(req.query.job_id) : undefined) })));
api.get('/activity', ah(async (req, res) => res.json({ activity: await svc.recentActivity(req.userId, 40, req.query.job_id ? Number(req.query.job_id) : null) })));
app.use('/api', api);

// ---------- Public careers API (no login) ----------
app.get('/public/careers/:company', ah(async (req, res) => res.json(await svc.publicJobs(req.params.company))));
app.get('/public/careers/:company/:job', ah(async (req, res) => {
  const { company, job } = await svc.publicJob(req.params.company, req.params.job);
  const { id, ...safe } = job;
  res.json({ company, job: safe });
}));
app.post('/public/careers/:company/:job/apply', limiter(20), ah(async (req, res) => {
  res.status(201).json(await svc.submitApplication(req.params.company, req.params.job, req.body));
}));

// No OAuth here: the connection link itself is the credential. Answer discovery probes with a clean 404
// instead of letting the single page app return HTML.
app.all(/^\/\.well-known\/.*/, (_req, res) => res.status(404).json({ error: 'not found' }));

// ---------- Frontend ----------
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api|public|mcp).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ---------- Errors ----------
app.use((err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ') });
  }
  if (err instanceof svc.AppError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error('[error]', err);
  res.status(500).json({ error: 'Something went wrong on our side' });
});

const port = Number(process.env.PORT) || 3000;
await initDb();
if (process.env.SEED_DEMO === 'true') {
  const { seedDemo } = await import('./seed.js');
  await seedDemo();
}
app.listen(port, () => console.log(`[shortlist] listening on :${port}`));
