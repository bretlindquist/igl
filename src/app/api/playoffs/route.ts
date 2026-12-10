import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { validateWinner, type PlayoffResults } from "@/lib/playoffs";

export const dynamic = "force-dynamic";
export const preferredRegion = "icn1";

// Keep local verification and preview deployments away from the league's results.
const pathname = process.env.VERCEL_ENV === "production"
  ? "playoffs/autumn-2026.json"
  : "playoffs/autumn-2026-test.json";
const headers = { "Cache-Control": "no-store" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });

async function readResults(): Promise<{ results: PlayoffResults; etag?: string }> {
  const blob = await get(pathname, { access: "private", useCache: false });
  if (!blob) return { results: {} };
  const results = await new Response(blob.stream).json() as PlayoffResults;
  return { results, etag: blob.blob.etag };
}

export async function GET() {
  try {
    const { results } = await readResults();
    return reply({ results });
  } catch (error) {
    console.error("Could not read playoff results", error);
    return reply({ error: "Results are temporarily unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object" || !("matchId" in payload) ||
      !("winner" in payload) || !("confirmed" in payload) || payload.confirmed !== true ||
      typeof payload.matchId !== "string" || typeof payload.winner !== "string" ||
      Object.keys(payload).length !== 3) {
    return reply({ error: "Confirm a winner for a valid match." }, 400);
  }
  const { matchId, winner } = payload;

  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { results, etag } = await readResults();
      const status = validateWinner(results, matchId, winner);
      if (status === "invalid") return reply({ error: "That player is not in a ready match." }, 400);
      if (status === "duplicate") return reply({ results });
      if (status === "conflict") {
        return reply({ results, error: "This match already has a winner. Ask the Commish for a correction." }, 409);
      }
      const updated = { ...results, [matchId]: { winner, reportedAt: new Date().toISOString() } };
      try {
        await put(pathname, JSON.stringify(updated), {
          access: "private",
          contentType: "application/json",
          allowOverwrite: Boolean(etag),
          ifMatch: etag,
        });
        return reply({ results: updated });
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) continue;
        // A separate request can create the file before this first write.
        if (!etag && (await readResults()).etag) continue;
        throw error;
      }
    }
    return reply({ error: "The bracket just changed. Please try again." }, 409);
  } catch (error) {
    console.error("Could not record playoff winner", error);
    return reply({ error: "Could not save the winner. Please try again." }, 503);
  }
}
