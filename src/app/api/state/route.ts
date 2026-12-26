import { optionalSignedInName } from "@/lib/actor";
import { jsonError, jsonOk } from "@/lib/api";
import { loadBoard, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const board = await loadBoard(await stageOf(request));
    const signedInName = await optionalSignedInName(request);
    return jsonOk({ ...board, signedInName });
  } catch {
    return jsonError("Could not load the grants board.", 500);
  }
}
