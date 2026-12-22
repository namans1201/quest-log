/**
 * Server-side environment access. Always read lazily (inside request handlers) so values are
 * picked up at runtime on Vercel rather than frozen at build time.
 */
const first = (...names: string[]) => {
  for (const n of names) {
    const v = (process.env[n] ?? "").trim();
    if (v) return v;
  }
  return "";
};

export type SupabaseConfig =
  | { mode: "local" }
  | { mode: "sync"; url: string; key: string }
  | { mode: "misconfigured"; reason: string };

/** The Vercel integration injects several spellings; any of them works. */
export function supabaseConfig(): SupabaseConfig {
  const url = first("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const key = first(
    "SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  );
  if (!url && !key) return { mode: "local" };
  if (!url) return { mode: "misconfigured", reason: "a Supabase key is set but SUPABASE_URL is missing" };
  if (!key) return { mode: "misconfigured", reason: "SUPABASE_URL is set but SUPABASE_PUBLISHABLE_KEY is missing" };
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol))
    return { mode: "misconfigured", reason: "SUPABASE_URL is not an http(s) URL" };
  return { mode: "sync", url, key };
}

export const cronSecret = () => first("CRON_SECRET");
export const isProd = () => process.env.NODE_ENV === "production";
export const onVercel = () => first("VERCEL") !== "";
