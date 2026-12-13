import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { q, one } from './db.js';
import { AppError, slugify, logActivity } from './services.js';

const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? null : 'dev-only-secret-change-me');
if (!JWT_SECRET) throw new Error('JWT_SECRET must be set in production');

const COOKIE = 'sl_session';
const isProd = process.env.NODE_ENV === 'production';

export const newMcpToken = () => 'sl_' + crypto.randomBytes(24).toString('base64url');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  company_name: z.string().trim().min(2).max(80),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

async function uniqueCompanySlug(name) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await one('SELECT 1 FROM users WHERE company_slug=$1', [slug]); i++) slug = `${base}-${i}`;
  return slug;
}

export async function createUser(input) {
  const data = registerSchema.parse(input);
  if (await one('SELECT 1 FROM users WHERE email=$1', [data.email])) throw new AppError(409, 'An account with this email already exists');
  const hash = await bcrypt.hash(data.password, 10);
  const user = await one(
    `INSERT INTO users (email, name, password_hash, company_name, company_slug, mcp_token)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [data.email, data.name, hash, data.company_name, await uniqueCompanySlug(data.company_name), newMcpToken()],
  );
  await logActivity(user.id, { actor: 'you', action: 'created_account', detail: data.company_name });
  return getMe(user.id);
}

export async function login(input) {
  const data = loginSchema.parse(input);
  const user = await one('SELECT id, password_hash FROM users WHERE email=$1', [data.email]);
  if (!user || !(await bcrypt.compare(data.password, user.password_hash))) throw new AppError(401, 'Wrong email or password');
  return getMe(user.id);
}

export async function getMe(userId) {
  return one(
    'SELECT id, email, name, company_name, company_slug, company_blurb, mcp_token, created_at FROM users WHERE id=$1',
    [userId],
  );
}

export async function updateCompany(userId, input) {
  const data = z
    .object({ company_name: z.string().trim().min(2).max(80).optional(), company_blurb: z.string().trim().max(600).optional(), name: z.string().trim().min(2).max(80).optional() })
    .parse(input);
  await q(
    'UPDATE users SET company_name=COALESCE($2, company_name), company_blurb=COALESCE($3, company_blurb), name=COALESCE($4, name) WHERE id=$1',
    [userId, data.company_name ?? null, data.company_blurb ?? null, data.name ?? null],
  );
  return getMe(userId);
}

export async function rotateMcpToken(userId) {
  await q('UPDATE users SET mcp_token=$2 WHERE id=$1', [userId, newMcpToken()]);
  await logActivity(userId, { actor: 'you', action: 'rotated_token', detail: 'Old Claude connection link revoked' });
  return getMe(userId);
}

export function setSession(res, userId) {
  const token = jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 7 * 24 * 3600 * 1000, path: '/' });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export function requireUser(req, _res, next) {
  try {
    const token = req.cookies?.[COOKIE];
    if (!token) throw new Error('no token');
    req.userId = jwt.verify(token, JWT_SECRET).sub;
    next();
  } catch {
    next(new AppError(401, 'Please log in'));
  }
}

// Constant time lookup is not needed here because the token is a random 192 bit value used as a key,
// but we still never log it and reject anything that does not look like one.
export async function userFromMcpToken(token) {
  if (!token || !/^sl_[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return one('SELECT id, company_name, company_slug FROM users WHERE mcp_token=$1', [token]);
}
