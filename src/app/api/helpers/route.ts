/**
 * GET /api/helpers -> every visible Helper with its Free/Busy status.
 * The browser polls this every ~30 seconds to keep badges fresh.
 */
import { getHelpersResponse } from "@/lib/server/registry";

export const dynamic = "force-dynamic";

export async function GET() {
  const body = await getHelpersResponse();
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
