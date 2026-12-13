// Creates a demo workspace for reviewers, once. The sample applicants are clearly fictional test data,
// submitted through the same code path as the real public apply form. Nothing here pretends to be AI output:
// they start unreviewed, and only Claude (via MCP) or a human in the app can score them.
import { one } from './db.js';
import * as auth from './auth.js';
import * as svc from './services.js';

export const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@shortlist.app';
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'ShortlistDemo2026';

const SAMPLES = [
  {
    name: 'Ananya Rao (sample)', email: 'ananya.sample@example.com', location: 'Bengaluru', links: 'linkedin.com/in/example-ananya',
    resume_text: `Operations Analyst, QuickKart (2 years)
- Owned weekly vendor reconciliation for 140 suppliers in Google Sheets and SQL; cut mismatches from 9% to 2%
- Built a Looker Studio dashboard for spend by category used by the CFO every Monday
- Ran the switch from paper reimbursements to a card based expense flow for 60 employees
Education: BCom, Christ University, 2022
Skills: Excel (pivots, XLOOKUP), SQL, Looker Studio, Zoho Books, stakeholder communication`,
    answers: ['At QuickKart I noticed duplicate vendor payments in our sheet, traced them to two people paying the same invoice, and set up a single approval column with a lock. Duplicates stopped the next month.', 'Immediately, 15 days notice'],
  },
  {
    name: 'Rohit Verma (sample)', email: 'rohit.sample@example.com', location: 'Pune', links: 'github.com/example-rohit',
    resume_text: `Final year BTech Mechanical, COEP (2026)
- Captain, college robotics team; managed a ₹2.4L budget and sponsor relations
- Summer intern at a logistics startup: tracked 300+ shipments daily, flagged delays to the ops lead
- Learning SQL through online courses
Skills: Excel, MS Office, leadership, public speaking`,
    answers: ['As robotics captain I had to cut our budget by 30% mid season, so I renegotiated two vendor quotes and reused parts from last year.', 'After graduation in May 2026'],
  },
  {
    name: 'Fatima Sheikh (sample)', email: 'fatima.sample@example.com', location: 'Hyderabad', links: '',
    resume_text: `Accounts Executive, Mehta & Co Chartered Accountants (3 years)
- Handled GST filings and monthly closing for 25 SME clients
- Prepared accounts payable ageing reports and chased overdue vendor bills
- Trained 2 juniors on Tally Prime
Education: MCom, Osmania University
Skills: Tally Prime, GST, Excel, accounts payable, bank reconciliation`,
    answers: ['A client had ₹6L stuck in unmatched bank entries. I matched them line by line over two weekends and found a missed refund.', '30 days notice'],
  },
  {
    name: 'Kevin D Souza (sample)', email: 'kevin.sample@example.com', location: 'Remote', links: '',
    resume_text: `Freelance graphic designer (4 years)
- Designed logos and social media posts for 40+ small businesses
- Comfortable with Canva, Figma, Photoshop
Looking to move into a business role.`,
    answers: ['I manage my own invoices.', 'Anytime'],
  },
];

export async function seedDemo() {
  if (await one('SELECT 1 FROM users WHERE email=$1', [DEMO_EMAIL])) return;
  const user = await auth.createUser({ name: 'Demo Founder', email: DEMO_EMAIL, password: DEMO_PASSWORD, company_name: 'Northwind Labs' });
  await auth.updateCompany(user.id, { company_blurb: 'Northwind Labs builds billing software for Indian clinics. 18 people, Bengaluru.' });
  const job = await svc.createJob(user.id, {
    title: 'Finance Operations Associate',
    department: 'Finance',
    location: 'Bengaluru, hybrid',
    employment_type: 'Full time',
    salary_range: '₹6 to 8 LPA',
    summary: 'Own our vendor payments, expense claims and monthly close as our first finance hire.',
    description: '## About the role\nYou will be the first finance person at Northwind Labs. You will run vendor payments, employee expense claims and the monthly close with our CA firm.\n\n## What you will do\n- Process and reconcile vendor bills every week\n- Run employee expense claims and card spends\n- Prepare the monthly close pack for our CA',
    requirements: ['1+ years in accounts payable, finance ops or audit', 'Strong Excel or Google Sheets', 'Clear written communication'],
    nice_to_have: ['Tally or Zoho Books', 'GST filings', 'SQL'],
    screening_questions: ['Tell us about a time you found and fixed a money mistake.', 'When can you join?'],
    scoring_rubric: 'Weigh hands on AP and reconciliation experience most. Ownership stories with numbers beat titles.',
    status: 'open',
  }, 'you');
  for (const s of SAMPLES) await svc.submitApplication(user.company_slug, job.slug, s);
  console.log(`[seed] demo workspace ready: ${DEMO_EMAIL}`);
}
