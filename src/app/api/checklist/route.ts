import { resolveActor } from "@/lib/actor";
import { readJson } from "@/lib/api";
import { checklistItems } from "@/lib/checklist";
import { saveChecklist, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const data = await readJson(request);
  if (!data) {
    return Response.json({ error: "Send a JSON body." }, { status: 400 });
  }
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
