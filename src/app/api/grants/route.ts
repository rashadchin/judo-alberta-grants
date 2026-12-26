import { deadlineInfo, compareDeadlines } from "@/lib/deadlines";
import { allRecords, grants } from "@/lib/catalog";
import { jsonError, jsonOk, readJson, readOwner, readPdfLink, readStatus, readText, requireActor } from "@/lib/api";
import { loadNeeded, loadWorkMap, saveWork, stageOf } from "@/lib/store";
import type { Fit, Level, Purpose } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const stage = await stageOf(request);
    const work = await loadWorkMap(stage);
    const needed = await loadNeeded(stage);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const level = url.searchParams.get("level") as Level | null;
    const fit = url.searchParams.get("fit") as Fit | null;
    const purpose = url.searchParams.get("purpose") as Purpose | null;
    const includePast = url.searchParams.get("includePast") === "1";
    const source = includePast ? allRecords : grants;
    const rows = source
      .filter((grant) => {
        if (level && grant.level !== level) return false;
        if (fit && grant.fit !== fit) return false;
        if (purpose && !grant.purposes.includes(purpose)) return false;
        if (!q) return true;
        const hay = `${grant.id} ${grant.program} ${grant.funder} ${grant.deadlineLabel} ${grant.pastCycle} ${grant.draftsOnFile ?? ""} ${grant.declinedNote ?? ""}`.toLowerCase();
        return hay.includes(q);
      })
      .sort(compareDeadlines)
      .map((grant) => ({
        ...grant,
        deadline: deadlineInfo(grant),
        work: work[grant.id],
        needed: needed.filter((item) => item.grantId === grant.id),
      }));
    return jsonOk({ grants: rows, count: rows.length });
  } catch {
    return jsonError("Could not list grants.", 500);
  }
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body.");
  const grantId = typeof body.id === "string" ? body.id : typeof body.grantId === "string" ? body.grantId : "";
  if (!grantId) return jsonError("Send a grant id.");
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
