import { jsonError, requireGrantId } from "@/lib/api";
import { loadPdfFile, stageOf } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const grantId = requireGrantId(id);
  if (grantId instanceof Response) return grantId;
  try {
    const file = await loadPdfFile(await stageOf(request), grantId);
    if (!file) return jsonError("No PDF draft yet.", 404);
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${file.filename.replace(/"/g, "")}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return jsonError("Could not open this PDF draft.", 500);
  }
}
