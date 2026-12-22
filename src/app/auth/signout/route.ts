import { NextResponse, type NextRequest } from "next/server";
import { foreignOrigin, syncConfig } from "@/lib/server/guard";
import { requestClient } from "@/lib/server/supabase";

/** POST: ends the session on this device and clears its cookies. */
export async function POST(req: NextRequest) {
  const config = syncConfig();
  if (config instanceof NextResponse) return config;
  const refused = foreignOrigin(req);
  if (refused) return refused;
  const session = requestClient(req, config);
  await session.signOut();
  return session.apply(new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } }));
}
