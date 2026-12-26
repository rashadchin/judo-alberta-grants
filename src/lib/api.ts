import { cleanName, resolveActor } from "./actor";
import { catalogById } from "./catalog";
import { cleanPdfLink } from "./links";
import { normalizeStatus } from "./store";
import type { Status } from "./types";

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status, headers: { "cache-control": "private, no-store" } });
}

export function jsonOk(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

const MAX_JSON_BYTES = 32_768;

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const length = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(length) && length > MAX_JSON_BYTES) return null;
    const text = await request.text();
    if (text.length > MAX_JSON_BYTES) return null;
    const body = JSON.parse(text) as unknown;
    if (!body || typeof body !== "object") return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function requireActor(request: Request, typedName: unknown): Promise<string | Response> {
  const actor = await resolveActor(request, typedName);
  if (!actor) return jsonError("Pick or type your name before saving.");
  return actor;
}

export function requireGrantId(id: string): string | Response {
  if (!catalogById.has(id)) return jsonError("Unknown grant.", 404);
  return id;
}

export function readStatus(value: unknown): Status | Response {
  if (typeof value !== "string") return jsonError("Choose a valid status.");
  const status = normalizeStatus(value);
  if (!status) return jsonError("Choose a valid status.");
  return status;
}

export function readText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function readOwner(value: unknown): string {
  return cleanName(value).slice(0, 80);
}

export function readPdfLink(value: unknown): string | Response {
  try {
    return cleanPdfLink(value);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Invalid PDF draft link.");
  }
}
