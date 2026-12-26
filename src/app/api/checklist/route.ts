import { resolveActor } from "@/lib/actor";
import { checklistItems } from "@/lib/checklist";
import { saveChecklist, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send a JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const data = body as Record<string, unknown>;
  const itemId = typeof data.itemId === "string" ? data.itemId : "";
  if (!checklistItems.some((item) => item.id === itemId)) {
    return Response.json({ error: "Unknown checklist item." }, { status: 400 });
  }
  if (typeof data.checked !== "boolean") {
    return Response.json({ error: "Send checked as true or false." }, { status: 400 });
  }
  const actor = await resolveActor(request, data.actor);
  if (!actor) {
    return Response.json({ error: "Pick or type your name before saving." }, { status: 400 });
  }
  try {
    const item = await saveChecklist({
      stage: await stageOf(request),
      itemId,
      checked: data.checked,
      actor,
    });
    return Response.json({ item }, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not save this checklist item." }, { status: 500 });
  }
}
