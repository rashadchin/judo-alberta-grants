import { jsonError, jsonOk, readJson, readStatus, requireActor, requireGrantId } from "@/lib/api";
import { loadWorkMap, saveWork, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  try {
    const work = (await loadWorkMap(await stageOf(request)))[grantId];
    return jsonOk({ grantId, status: work.status, owner: work.owner, updatedAt: work.updatedAt, updatedBy: work.updatedBy });
  } catch {
    return jsonError("Could not load this status.", 500);
  }
}

async function writeStatus(request: Request, id: string) {
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  const status = readStatus(body.status);
  if (status instanceof Response) return status;
  try {
    const work = await saveWork({
      stage: await stageOf(request),
      grantId,
      status,
      actor,
    });
    return jsonOk({ work });
  } catch {
    return jsonError("Could not save this status.", 500);
  }
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  return writeStatus(request, id);
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return writeStatus(request, id);
}
