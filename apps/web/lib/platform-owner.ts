import { cookies, headers } from 'next/headers';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
const COOKIE = 'contractoros_platform_owner';
function secret() { const s = process.env.CONTRACTOROS_PLATFORM_SESSION_SECRET; return s && s.length >= 32 ? s : null; }
function signature(value: string, key: string) { return createHmac('sha256', key).update(value).digest('hex'); }
function equal(a: string, b: string) { const x=Buffer.from(a), y=Buffer.from(b); return x.length===y.length && timingSafeEqual(x,y); }
export function verifyOwnerCookie(value?: string): boolean {
  const key=secret(); if (!key || !value) return false;
  const [expiry, nonce, sig, extra] = value.split('.');
  if (extra || !expiry || !nonce || !sig || !/^\d+$/.test(expiry) || !/^[a-f0-9]{32}$/.test(nonce)) return false;
  if (Number(expiry) < Date.now() || Number(expiry) > Date.now()+86400000) return false;
  return equal(sig, signature(`${expiry}.${nonce}`,key));
}
export function createOwnerCookie(): string {
  const key=secret(); if (!key) throw new Error('Platform session secret not configured');
  const nonceBytes = randomBytes(16);
  const expiry=String(Date.now()+3600000), nonce=nonceBytes.toString('hex');
  return `${expiry}.${nonce}.${signature(`${expiry}.${nonce}`,key)}`;
}
export async function ownerAuthorized(): Promise<boolean> {
  const c=await cookies(); return verifyOwnerCookie(c.get(COOKIE)?.value);
}
export async function sameOrigin(): Promise<boolean> {
  const h = await headers();
  const origin = h.get('origin');
  const forwardedHost = h.get('x-forwarded-host');
  const configured = process.env.CONTRACTOROS_PLATFORM_ORIGIN;

  if (!origin || !configured) return false;

  try {
    const actual = new URL(origin);
    const trusted = new URL(configured);

    // Normal HTTPS requests
    if (actual.origin === trusted.origin) {
      return actual.protocol === 'https:';
    }

    // Codespaces local proxy compatibility
    const codespacesProxy =
      process.env.CODESPACES === 'true' &&
      process.env.CONTRACTOROS_ALLOW_CODESPACES_PROXY === 'true' &&
      trusted.protocol === 'https:' &&
      trusted.hostname.endsWith('.app.github.dev') &&
      forwardedHost === trusted.host &&
      actual.origin === 'http://localhost:3000';

    return codespacesProxy;
  } catch {
    return false;
  }
}
export const ownerCookieName=COOKIE;
export function safeCompare(a:string,b:string):boolean {return !!a && !!b && equal(a,b);}
