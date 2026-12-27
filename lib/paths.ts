/** Only follow redirects inside this site. */
export const safePath = (path: string | null) =>
  path && path.startsWith('/') && !/^\/[/\\]/.test(path) ? path : '/';

export const loginPath = (next: string) => `/auth?redirect=${encodeURIComponent(next)}`;

/** Accepts a full invite link or just the code. */
export function inviteCode(text: string): string | null {
  const fromLink = text.match(/\/challenge\/join\/([a-z0-9]+)/i)?.[1];
  const code = (fromLink ?? text).trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}
