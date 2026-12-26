import { jsonError, jsonOk, readJson, readPdfLink, requireActor, requireGrantId } from "@/lib/api";
import { loadWorkMap, savePdfFile, savePdfLink, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const MAX_PDF_BYTES = 8 * 1024 * 1024;

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  try {
    const work = (await loadWorkMap(await stageOf(request)))[grantId];
    return jsonOk({
      grantId,
      pdfDraftLink: work.pdfDraftLink,
      hasPdfDraft: Boolean(work.pdfDraftLink),
    });
  } catch {
    return jsonError("Could not load this PDF draft link.", 500);
  }
}

async function writeLink(request: Request, id: string) {
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  const contentType = request.headers.get("content-type") ?? "";
  const stage = await stageOf(request);

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const actor = await requireActor(request, form.get("actor"));
    if (actor instanceof Response) return actor;
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Attach a PDF file.");
    if (file.type && file.type !== "application/pdf") return jsonError("Upload a PDF file.");
    if (file.size > MAX_PDF_BYTES) return jsonError("PDF drafts must be 8 MB or smaller.");
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 4).toString() !== "%PDF") return jsonError("Upload a PDF file.");
    try {
      const work = await savePdfFile({
        stage,
        grantId,
        filename: file.name.slice(0, 180) || "draft.pdf",
        contentType: "application/pdf",
        bytes,
        actor,
      });
      return jsonOk({ work });
    } catch {
      return jsonError("Could not save this PDF draft.", 500);
    }
  }

  const body = await readJson(request);
  if (!body) return jsonError("Send a JSON body or a PDF upload.");
  const actor = await requireActor(request, body.actor);
  if (actor instanceof Response) return actor;
  const link = readPdfLink(body.pdfDraftLink ?? body.link ?? "");
  if (link instanceof Response) return link;
  try {
    const work = await savePdfLink({ stage, grantId, pdfDraftLink: link, actor });
    return jsonOk({ work });
  } catch {
    return jsonError("Could not save this PDF draft link.", 500);
  }
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  return writeLink(request, id);
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return writeLink(request, id);
}
