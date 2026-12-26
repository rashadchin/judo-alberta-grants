import { cleanName } from "@/lib/actor";
import { jsonError, jsonOk, readJson, readText, requireActor, requireGrantId } from "@/lib/api";
import { addNeeded, loadNeeded, MAX_NEEDED_PER_GRANT, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  try {
    const needed = await loadNeeded(await stageOf(request), grantId);
    return jsonOk({ grantId, needed });
  } catch {
    return jsonError("Could not load needed items.", 500);
  }
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  const text = readText(body.text, 500);
  const assignee = cleanName(body.assignee).slice(0, 60);
  if (!text) return jsonError("Describe what is needed.");
  if (!assignee) return jsonError("Assign this item to a person or role.");
  try {
    const item = await addNeeded({
      stage: await stageOf(request),
      grantId,
      text,
      assignee,
      actor,
    });
    return jsonOk({ item }, 201);
  } catch (error) {
    if (error instanceof Error && error.message === "NEEDED_LIMIT") {
      return jsonError(`This grant already has ${MAX_NEEDED_PER_GRANT} needed items.`);
    }
    return jsonError("Could not add this needed item.", 500);
  }
}
