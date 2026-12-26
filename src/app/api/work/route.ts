import { jsonError, jsonOk, readJson, readOwner, readStatus, readText, requireActor } from "@/lib/api";
import { saveWork, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const grantId = typeof body.grantId === "string" ? body.grantId : "";
  if (!grantId) return jsonError("Send a grant id.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  const status = readStatus(body.status);
  if (status instanceof Response) return status;
  try {
    const work = await saveWork({
      stage: await stageOf(request),
      grantId,
      status,
      owner: readOwner(body.owner),
      notes: readText(body.notes, 4000),
      actor,
    });
    return jsonOk({ work });
  } catch {
    return jsonError("Could not save this update.", 500);
  }
}

export async function POST(request: Request) {
  return PATCH(request);
}
