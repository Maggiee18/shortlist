// End to end check against a running Shortlist: talks MCP exactly like Claude does,
// applies through the public form like a candidate, then edits like a human in the app.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE = process.env.BASE || 'http://localhost:3000';
const EMAIL = process.env.EMAIL || 'demo@shortlist.app';
const PASSWORD = process.env.PASSWORD || 'ShortlistDemo2026';
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok  ', m); };
const parse = (r) => JSON.parse(r.content[0].text.split('\n\n').slice(1).join('\n\n'));

// 1. Log in as the human, read the private connection link
const login = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
assert(login.ok, 'human can log in');
const cookie = login.headers.get('set-cookie').split(';')[0];
const me = (await (await fetch(`${BASE}/api/me`, { headers: { cookie } })).json()).user;
const api = (p, o = {}) => fetch(`${BASE}/api${p}`, { ...o, headers: { cookie, 'content-type': 'application/json', ...(o.headers || {}) } }).then((r) => r.json());

// 2. Bad token is refused
const bad = new Client({ name: 'e2e', version: '1' });
try { await bad.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp/sl_notarealtokennotarealtoken`))); assert(false, 'bad token refused'); }
catch { assert(true, 'bad token refused'); }

// 3. Connect like Claude and discover tools
const client = new Client({ name: 'e2e-claude', version: '1' });
await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp/${me.mcp_token}`)));
const { tools } = await client.listTools();
assert(tools.length >= 10, `discovered ${tools.length} tools: ${tools.map((t) => t.name).join(', ')}`);

// 4. CREATE via MCP
const created = parse(await client.callTool({ name: 'create_job_post', arguments: {
  title: 'E2E Backend Intern', location: 'Remote, India', employment_type: 'Internship',
  description: '## Role\nBuild APIs.', requirements: ['Node.js', 'SQL'], screening_questions: ['Link one project you built'], publish: true } }));
assert(created.status === 'open' && created.public_apply_page, 'Claude created and published a job');

// 5. Invalid input is rejected cleanly
const invalid = await client.callTool({ name: 'save_applicant_review', arguments: { applicant_id: 1, score: 400, summary: 'x' } });
assert(invalid.isError, 'invalid review rejected');

// 6. Candidate applies on the live page
const [company, jobSlug] = created.public_apply_page.split('/careers/')[1].split('/');
const apply = await fetch(`${BASE}/public/careers/${company}/${jobSlug}/apply`, { method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name: 'Test Candidate', email: `t${Date.now()}@example.com`, resume_text: 'Built a REST API in Node.js with Postgres serving 2k users. Wrote SQL reports.', answers: ['github.com/x/y'] }) });
assert(apply.status === 201, 'candidate applied through public form');

// 7. Claude reads applicants and saves a review
const apps = parse(await client.callTool({ name: 'list_applicants', arguments: { job_id: created.job_id, unreviewed_only: true } }));
assert(apps.length === 1 && apps[0].resume_text.includes('REST API'), 'Claude can read the resume');
const rev = parse(await client.callTool({ name: 'save_applicant_review', arguments: { applicant_id: apps[0].applicant_id, score: 82, summary: 'Solid Node and SQL.', strengths: ['Shipped API'], concerns: [], move_to_stage: 'shortlisted' } }));
assert(rev.score === 82 && rev.stage === 'shortlisted', 'review stored by Claude');

// 8. Human sees it and edits it
const seen = (await api(`/applicants/${apps[0].applicant_id}`)).applicant;
assert(seen.reviewed_by === 'claude' && seen.score === 82, 'human sees Claude review in app');
const edited = (await api(`/applicants/${apps[0].applicant_id}`, { method: 'PATCH', body: JSON.stringify({ stage: 'interview', score: 88, notes: 'Strong call' }) })).applicant;
assert(edited.stage === 'interview' && edited.score === 88, 'human edited stage and score');
const job = (await api(`/jobs/${created.job_id}`, { method: 'PATCH', body: JSON.stringify({ salary_range: '₹30k per month' }) })).job;
assert(job.salary_range === '₹30k per month', 'human edited job post');

// 9. Persisted: Claude sees the human's edit
const again = parse(await client.callTool({ name: 'get_applicant', arguments: { applicant_id: apps[0].applicant_id } }));
assert(again.stage === 'interview' && again.score === 88 && again.notes === 'Strong call', 'edit persisted and visible to Claude');
const rep = parse(await client.callTool({ name: 'pipeline_report', arguments: { job_id: created.job_id } }));
assert(rep[0].by_stage.interview === 1, 'pipeline report reflects data');

// 10. Isolation: another workspace cannot touch this job
const other = await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Other', email: `o${Date.now()}@example.com`, password: 'password123', company_name: 'Other Co' }) });
const otherCookie = other.headers.get('set-cookie').split(';')[0];
const otherMe = (await (await fetch(`${BASE}/api/me`, { headers: { cookie: otherCookie } })).json()).user;
const c2 = new Client({ name: 'e2e-other', version: '1' });
await c2.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp/${otherMe.mcp_token}`)));
const steal = await c2.callTool({ name: 'get_applicant', arguments: { applicant_id: apps[0].applicant_id } });
assert(steal.isError, 'other workspace cannot read this applicant');

// cleanup the e2e job
await api(`/jobs/${created.job_id}`, { method: 'DELETE' });
console.log('\nALL CHECKS PASSED');
process.exit(0);
