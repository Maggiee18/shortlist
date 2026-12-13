# Shortlist
 
**The hiring desk your Claude runs.** Post jobs, collect applications on a live careers page, and let your own Claude review every applicant. Shortlist has no AI inside: the customer's Claude plan does the reading and writing through MCP, and Shortlist does the hosting, storage, pipeline and teamwork.
 
Built for the Volopay Product & Tech assignment.
 
**Live demo:** https://shortlist-bcxz.onrender.com
(Free tier: the first request after 15 idle minutes takes 30 to 50 seconds while the service wakes up.)
 
## How it works
 
```
 Recruiter ──types──▶ Claude (customer's own plan)
                         │  MCP over HTTPS (Streamable HTTP, JSON-RPC)
                         ▼
             ┌──────────────────────────── Shortlist (one Node service) ───┐
             │  /mcp/<token>   MCP server: 12 tools, scoped to one workspace │
             │  /api/*         REST for the web app (cookie session)        │
             │  /public/*      Careers page API (no login)                  │
             │  services.js    one business layer used by MCP and REST      │
             └───────────────────────────┬──────────────────────────────────┘
                                         ▼
                                  Postgres (Neon)
                                         ▲
 Candidates ──apply on──▶ /careers/<company>/<job>      Team ──edits in──▶ /app
```
 
**MCP vs REST.** The REST API is for our own React app: fixed endpoints our code calls. The MCP endpoint is for Claude: on connect, Claude calls `initialize`, then `tools/list` and receives each tool's name, description and JSON schema. Claude decides which tool to call and with what arguments from the user's plain English request, then calls `tools/call`. Both paths run the same functions in `server/services.js`, so a change made by Claude shows up in the app, and an edit made in the app is what Claude reads next time.
 
## MCP tools
 
| Tool | What it does |
|---|---|
| `get_workspace` | Company, careers page link, jobs and counts |
| `create_job_post` | Creates a job (description, requirements, screening questions, private rubric), optionally publishes it |
| `list_jobs`, `get_job` | Read jobs with applicant counts |
| `update_job_post`, `set_job_status` | Edit a post; open, close or unpublish it |
| `list_applicants`, `get_applicant` | Real applications with resume text and screening answers |
| `save_applicant_review` | Stores Claude's score, summary, strengths, concerns and optional stage |
| `move_applicants` | Bulk stage changes with a note |
| `add_applicant_note` | Appends a note to an applicant |
| `pipeline_report` | Live counts per stage, average and top scores, top candidates |
 
Every tool validates input with Zod, runs a real database operation, logs an activity row (shown in the app as "Claude"), and returns links back into Shortlist.
 
## Connect Claude
 
1. Log in to Shortlist and open **Connect Claude**. Copy your private connection link (`https://<your-app>/mcp/sl_...`).
2. In Claude (claude.ai or desktop) go to **Settings → Connectors → Add custom connector**. Name it Shortlist, paste the link as the URL, leave OAuth empty, save.
3. In a new chat, enable Shortlist in the tools menu and try:
   *"Create a job post in Shortlist for a backend engineering intern, remote in India, ₹30k a month. Add three screening questions and a scoring rubric, then publish it."*
 
Custom connectors may need a paid Claude plan; check Claude's help centre for your plan.
 
**Test login:** `demo@shortlist.app` / `ShortlistDemo2026` (created when `SEED_DEMO=true`). The demo role has four clearly labelled sample applicants, unreviewed, so you can ask Claude to review them. The demo credentials are public, so use `SEED_DEMO=false` for any real deployment.
 
## Deploy (Render + Neon, free tiers)
 
1. **Database:** create a free project at neon.tech, copy the connection string (`postgresql://...sslmode=require`).
2. **Code:** push this folder to a GitHub repo.
3. **App:** on render.com choose New → Blueprint, pick the repo (it reads `render.yaml`), paste the Neon string into `DATABASE_URL`, deploy.
4. Open `https://<service>.onrender.com/healthz`, then the site. Tables are created on first start.
 
Render's free tier sleeps after 15 idle minutes; the first request then takes about 30 to 50 seconds. Open the site once before a demo.
 
**Verify the deployment** (this runs 14 end to end checks through real MCP against your live URL):
 
```bash
# macOS / Linux
BASE=https://<your-service>.onrender.com npm run test:e2e
```
 
```powershell
# Windows PowerShell
$env:BASE="https://<your-service>.onrender.com"
npm run test:e2e
```
 
Use the bare URL: no trailing slash and no `/healthz`, otherwise requests go to `//api/...` and return 404.
 
**Before real use:** set `SEED_DEMO` to `false` in Render's environment settings so the public demo account is not created.
 
### Troubleshooting
 
| Symptom | Fix |
|---|---|
| Build fails, or `/healthz` does not respond | Check the Render logs; confirm `DATABASE_URL` is set to the full Neon string (with the real password, not asterisks) |
| Database connection or auth error | Remove `&channel_binding=require` from the Neon string and keep `sslmode=require` |
| `FAIL: human can log in` in the e2e test | Check `BASE` has no trailing slash, the service is awake, and `SEED_DEMO=true` if you are using the demo login |
| `npm install` fails with `ECONNRESET` on Windows | Network drop: run `npm cache verify`, delete `node_modules`, retry (or use a shorter path such as `C:\dev\shortlist`) |
| Too many login attempts | Login, register, apply and MCP are rate limited; wait a few minutes |
 
## Run locally
 
```bash
npm install
npm run build          # installs and builds the React client
SEED_DEMO=true npm start   # http://localhost:3000, uses PGlite in ./data when DATABASE_URL is empty
BASE=http://localhost:3000 npm run test:e2e   # 14 end to end checks through real MCP
```
 
On Windows PowerShell, set variables with `$env:` instead:
 
```powershell
npm install
npm run build
$env:SEED_DEMO="true"; npm start
# in a second terminal
$env:BASE="http://localhost:3000"; npm run test:e2e
```
 
For frontend work run `npm run dev` in the root and `npm --prefix client run dev` (Vite proxies to :3000).
 
## Security
 
* **No AI anywhere:** no OpenAI, Anthropic, Gemini or model libraries in either package.json.
* **Workspace isolation:** every query is scoped by the owner's id, for REST and MCP alike. The e2e test proves one workspace's token cannot read another's applicant.
* **MCP auth:** each workspace gets a random 192 bit token inside its connection link. Treat the link like a password; users can reset it, which revokes the old link at once. Full OAuth 2.1 for connectors is the next step; the link token was the safest option that fits 24 hours.
* **Web auth:** bcrypt password hashes, JWT in an httpOnly SameSite=Lax cookie (Secure in production), rate limits on login, register, apply and MCP.
* **Input:** Zod on every write, parameterised SQL only, Markdown sanitised with DOMPurify, Helmet headers, 1 MB body limit, same origin app so no open CORS.
* **Secrets:** only in environment variables; `.env` is git ignored.
 
## Stack
 
Node 22, Express 5, `@modelcontextprotocol/sdk` (Streamable HTTP, stateless), Postgres (`pg`) with PGlite for local runs, React 19, Vite, Tailwind 4, lucide icons.
 
