/** Pure URL helpers: where we are, and where it is safe to send someone. */

const BASE = "http://questlog.invalid";
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;

/**
 * A same-site path (+ query/hash) to redirect to after sign-in, or "/".
 * The value is resolved as a URL the way a browser would (which strips tabs and newlines, and treats
 * "\" as "/"), so tricks such as "/\t/evil.com" can't slip through as a protocol-relative address.
 */
export function safeNext(v: string | null | undefined): string {
  if (!v || v.length > 512 || !v.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(v)) return "/";
  if (!URL.canParse(v, BASE)) return "/";
  const u = new URL(v, BASE);
  if (u.origin !== BASE) return "/";
  // "/.//evil.com" resolves to the path "//evil.com", which is protocol-relative when used on its own.
  if (u.pathname.startsWith("//") || /^\/(api|auth)(\/|$)/.test(u.pathname)) return "/";
  return u.pathname + u.search + u.hash;
}

const firstValue = (v: string | null) => v?.split(",")[0].trim() || "";

/**
 * The public origin of this request. `x-forwarded-host` is only believed on Vercel, whose edge sets it;
 * elsewhere the Host header is used, so a client can't point our redirects somewhere else.
 */
export function siteOrigin(req: { headers: Headers; url: string }, trustForwardedHost: boolean): string {
  const own = new URL(req.url);
  const host =
    [trustForwardedHost ? firstValue(req.headers.get("x-forwarded-host")) : "", firstValue(req.headers.get("host"))].find((h) =>
      HOST_RE.test(h),
    ) ?? own.host;
  const forwarded = firstValue(req.headers.get("x-forwarded-proto"));
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : own.protocol.slice(0, -1);
  return new URL(`${proto}://${host}`).origin;
}
