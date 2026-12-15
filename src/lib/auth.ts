// Lightweight account system on top of the existing Firebase RTDB.
// Accounts live under `users/{emailKey}` so lookups are a single direct
// read (RTDB has no field queries). Passwords are stored as a salted
// SHA-256 digest — never in plain text.

import { getData, setData, updateData, deleteData } from './firebase';

export interface AppUser {
  key: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  status: 'active' | 'blocked';
  createdAt: number;
  lastLoginAt: number;
  loginCount: number;
}

export type AuthResult = { ok: true; user: AppUser } | { ok: false; error: string };

const SESSION_KEY = 'online_shop_user_session';

/** Firebase keys cannot contain . $ # [ ] / */
export function emailToKey(email: string): string {
  return String(email || '').trim().toLowerCase().replace(/[.#$/[\]\\]/g, '_');
}

async function sha256Hex(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fall through to non-subtle hash (insecure contexts) */
  }
  // Simple FNV-1a based fallback so login still works without subtle crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < text.length; i += 1) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= text.charCodeAt(text.length - 1 - i);
    h2 = Math.imul(h2, 0x811c9dc5);
  }
  return `fnv${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

async function hashPassword(email: string, password: string): Promise<string> {
  return sha256Hex(`onlineshop::${emailToKey(email)}::${password}`);
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function toAppUser(key: string, record: Record<string, any>): AppUser {
  const now = Date.now();
  return {
    key,
    email: String(record?.email || key),
    name: String(record?.name || ''),
    role: record?.role === 'admin' ? 'admin' : 'user',
    status: record?.status === 'blocked' ? 'blocked' : 'active',
    createdAt: Number(record?.createdAt) || now,
    lastLoginAt: Number(record?.lastLoginAt) || 0,
    loginCount: Number(record?.loginCount) || 0,
  };
}

/* ------------------------------ session ------------------------------ */

export function loadSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.email === 'string' ? (parsed as AppUser) : null;
  } catch {
    return null;
  }
}

export function saveSession(user: AppUser): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    /* storage unavailable */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
}

/* ------------------------------- actions ------------------------------ */

export async function signUpUser(name: string, email: string, password: string): Promise<AuthResult> {
  const cleanEmail = normalizeEmail(email);
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) return { ok: false, error: 'Please enter your name.' };
  if (!isValidEmail(cleanEmail)) return { ok: false, error: 'Enter a valid email address.' };
  if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  const key = emailToKey(cleanEmail);
  const existing = await getData<Record<string, any>>(`users/${key}`);
  if (existing) return { ok: false, error: 'An account with this email already exists.' };

  const now = Date.now();
  const record = {
    email: cleanEmail,
    name: cleanName,
    role: 'user',
    status: 'active',
    createdAt: now,
    lastLoginAt: now,
    loginCount: 1,
    passHash: await hashPassword(cleanEmail, password),
  };
  await setData(`users/${key}`, record);
  const user = toAppUser(key, record);
  saveSession(user);
  return { ok: true, user };
}

export async function logInUser(email: string, password: string): Promise<AuthResult> {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) return { ok: false, error: 'Enter a valid email address.' };

  const key = emailToKey(cleanEmail);
  const record = await getData<Record<string, any>>(`users/${key}`);
  if (!record) return { ok: false, error: 'No account found with this email.' };
  if (record.status === 'blocked') return { ok: false, error: 'This account has been blocked by the admin.' };

  const hash = await hashPassword(cleanEmail, password);
  if (String(record.passHash || '') !== hash) return { ok: false, error: 'Incorrect password. Please try again.' };

  const now = Date.now();
  const loginCount = Number(record.loginCount || 0) + 1;
  await updateData(`users/${key}`, { lastLoginAt: now, loginCount });
  const user = toAppUser(key, { ...record, lastLoginAt: now, loginCount });
  saveSession(user);
  return { ok: true, user };
}

export function logOutUser(): void {
  clearSession();
}

/* --------------------------- admin management -------------------------- */

export async function fetchUsers(): Promise<AppUser[]> {
  const data = await getData<Record<string, Record<string, any>>>('users');
  if (!data) return [];
  return Object.entries(data)
    .map(([key, record]) => toAppUser(key, record || {}))
    .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
}

export async function setUserBlocked(key: string, blocked: boolean): Promise<void> {
  await updateData(`users/${key}`, { status: blocked ? 'blocked' : 'active' });
}

export async function deleteUserAccount(key: string): Promise<void> {
  await deleteData(`users/${key}`);
}
