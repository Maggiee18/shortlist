import { Link } from 'react-router-dom';
import { Sparkles, Globe, Database, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/ui.jsx';
import { useAuth } from '../App.jsx';

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-md min-w-0">
      <div className="rounded-2xl bg-claude-soft border border-claude/20 p-4 text-sm shadow-sm">
        <div className="flex items-center gap-2 text-claude font-medium text-xs"><Sparkles size={14} /> In your Claude</div>
        <p className="mt-2 text-ink">Review today's applicants for the Finance Ops role and shortlist anyone with real AP experience.</p>
      </div>
      <div className="ml-8 -mt-1 h-6 border-l-2 border-dashed border-claude/40" aria-hidden />
      <div className="rounded-2xl bg-white border border-rule shadow-[0_18px_40px_-24px_rgba(20,33,61,.45)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-rule flex items-center justify-between text-xs text-muted">
          <span>Shortlist · Finance Operations Associate</span>
          <span className="text-go font-medium">Live</span>
        </div>
        {[
          { n: 'Ananya R.', s: 88, line: <>Cut vendor mismatches <span className="marker">from 9% to 2%</span></>, st: 'Shortlisted' },
          { n: 'Fatima S.', s: 81, line: <>Ran <span className="marker">AP ageing for 25 clients</span></>, st: 'Shortlisted' },
          { n: 'Rohit V.', s: 54, line: <>Managed a ₹2.4L team budget</>, st: 'Screening' },
        ].map((r) => (
          <div key={r.n} className="px-4 py-3 border-b border-rule last:border-0 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm">{r.n}</div>
              <div className="text-xs text-ink-soft truncate">{r.line}</div>
            </div>
            <span className="text-[11px] rounded-full border border-rule px-2 py-0.5">{r.st}</span>
            <span className="font-display font-bold w-8 text-right">{r.s}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted mt-3 text-center">Illustration. Scores are written by your Claude and saved in Shortlist.</p>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-full">
      <header className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <Link to="/app" className="btn btn-primary">Open your desk</Link>
          ) : (
            <>
              <Link to="/login" className="btn">Log in</Link>
              <Link to="/register" className="btn btn-primary">Start free</Link>
            </>
          )}
        </nav>
      </header>

      <section className="max-w-6xl mx-auto px-6 pt-10 pb-20 grid grid-cols-1 md:grid-cols-[1.1fr_1fr] gap-14 items-center">
        <div className="min-w-0">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-[1.02] text-ink">
            Your Claude reads every application. Shortlist runs the hiring.
          </h1>
          <p className="mt-6 text-lg text-ink-soft max-w-xl leading-relaxed">
            Connect the Claude plan you already pay for. Ask it to write a job post and it goes live on your careers page.
            Candidates apply. Claude reviews them and Shortlist keeps the scores, the pipeline and the history for your whole team.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="btn btn-primary text-base px-5 py-3">Create your hiring desk</Link>
            <Link to="/careers/northwind-labs" className="btn btn-ghost text-base px-5 py-3">See a live careers page</Link>
          </div>
          <p className="mt-4 text-sm text-muted">Free for one open role. No AI keys, no AI bill from us.</p>
        </div>
        <HeroVisual />
      </section>

      <section className="bg-white border-y border-rule">
        <div className="max-w-6xl mx-auto px-6 py-16">
          <h2 className="text-3xl font-bold max-w-2xl">From a sentence in Claude to a hire, in four moves</h2>
          <ol className="mt-10 grid md:grid-cols-4 gap-8">
            {[
              ['Ask Claude for the role', 'Describe who you need. Claude writes the post, screening questions and a private scoring rubric, then publishes it into Shortlist.'],
              ['Candidates apply', 'Your careers page is live around the clock. Applications land in Shortlist, even when Claude is closed.'],
              ['Claude reviews the pile', '"Review today\'s applicants." Claude reads each resume and saves a score, strengths and concerns back to Shortlist.'],
              ['Your team decides', 'Drag people across stages, override any score and add notes. Every change is kept, with who made it.'],
            ].map(([t, d], i) => (
              <li key={t}>
                <div className="font-display text-sm font-semibold text-claude">Step {i + 1}</div>
                <h3 className="mt-1 text-lg font-semibold">{t}</h3>
                <p className="mt-2 text-sm text-ink-soft leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 py-16 grid md:grid-cols-[1fr_1.4fr] gap-12">
        <h2 className="text-3xl font-bold">Why not just paste resumes into Claude?</h2>
        <div className="grid sm:grid-cols-2 gap-8">
          {[
            [Globe, 'Candidates need somewhere to apply', 'A chat cannot host a job page or collect applications at 2am. Shortlist can.'],
            [Database, 'Hiring outlives a chat', 'Scores, stages and notes stay put for weeks, across every role and every teammate.'],
            [Sparkles, 'Claude works on real data', 'Claude pulls live applicants through MCP and writes results back. No copy and paste.'],
            [ShieldCheck, 'No AI inside, so no AI markup', 'Thinking runs on your own Claude plan. We charge for the desk, not for tokens.'],
          ].map(([Icon, t, d]) => (
            <div key={t}>
              <Icon size={20} className="text-claude" />
              <h3 className="mt-2 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-soft leading-relaxed">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className="max-w-6xl mx-auto px-6 py-16">
          <h2 className="text-3xl font-bold">Simple pricing</h2>
          <div className="mt-8 grid md:grid-cols-3 gap-6">
            {[
              ['Free', '₹0', '1 open role, 50 applicants a month, careers page and Claude connection'],
              ['Team', '₹1,499 / month', 'Unlimited roles and applicants, 5 seats, custom careers page'],
              ['Agency', '₹4,999 / month', 'Separate client workspaces, 20 seats, export and audit history'],
            ].map(([n, p, d]) => (
              <div key={n} className="border border-white/15 rounded-xl p-6">
                <div className="text-white/70 text-sm">{n}</div>
                <div className="font-display text-3xl font-bold mt-1">{p}</div>
                <p className="text-sm text-white/70 mt-3 leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="max-w-6xl mx-auto px-6 py-8 text-sm text-muted flex flex-wrap justify-between gap-3">
        <span>Shortlist. The hiring desk your Claude runs.</span>
        <span>Reviewers: log in with demo@shortlist.app / ShortlistDemo2026</span>
      </footer>
    </div>
  );
}
