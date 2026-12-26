import { cleanName } from "@/lib/actor";
import { jsonError, jsonOk, readJson, readText, requireActor } from "@/lib/api";
import { loadNeeded, stageOf, updateNeeded } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const item = (await loadNeeded(await stageOf(request))).find((entry) => entry.id === id);
    if (!item) return jsonError("Unknown needed item.", 404);
    return jsonOk({ item });
  } catch {
    return jsonError("Could not load this needed item.", 500);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  try {
    const item = await updateNeeded({
      stage: await stageOf(request),
      id,
      actor,
      text: body.text !== undefined ? readText(body.text, 500) : undefined,
      assignee: body.assignee !== undefined ? cleanName(body.assignee).slice(0, 60) : undefined,
      done: typeof body.done === "boolean" ? body.done : undefined,
    });
    return jsonOk({ item });
  } catch {
    return jsonError("Could not update this needed item.", 500);
  }
}

export async function POST(request: Request, context: Params) {
  return PATCH(request, context);
}
