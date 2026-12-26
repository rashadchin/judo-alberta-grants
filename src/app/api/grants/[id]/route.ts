import { deadlineInfo } from "@/lib/deadlines";
import { catalogById } from "@/lib/catalog";
import {
  jsonError,
  jsonOk,
  readJson,
  readOwner,
  readPdfLink,
  readStatus,
  readText,
  requireActor,
  requireGrantId,
} from "@/lib/api";
import { loadNeeded, loadWorkMap, saveWork, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  try {
    const stage = await stageOf(request);
    const grant = catalogById.get(grantId)!;
    const work = (await loadWorkMap(stage))[grantId];
    const needed = await loadNeeded(stage, grantId);
    return jsonOk({ grant: { ...grant, deadline: deadlineInfo(grant), work, needed } });
  } catch {
    return jsonError("Could not load this grant.", 500);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  let status;
  if (body.status !== undefined) {
    const parsed = readStatus(body.status);
    if (parsed instanceof Response) return parsed;
    status = parsed;
  }
  let pdfDraftLink;
  if (body.pdfDraftLink !== undefined) {
    const link = readPdfLink(body.pdfDraftLink);
    if (link instanceof Response) return link;
    pdfDraftLink = link;
  }
  try {
    const work = await saveWork({
      stage: await stageOf(request),
      grantId,
      actor,
      status,
      owner: body.owner !== undefined ? readOwner(body.owner) : undefined,
      notes: body.notes !== undefined ? readText(body.notes, 4000) : undefined,
      pdfDraftLink,
    });
    return jsonOk({ work });
  } catch {
    return jsonError("Could not save this grant.", 500);
  }
}
