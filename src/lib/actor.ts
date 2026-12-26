import { getIdentity } from "../../cursor/identity";

const NAME_MAX = 60;

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

export async function optionalSignedInName(request: Request): Promise<string> {
  const identity = await getIdentity(request);
  if (!identity.verified || identity.simulated) return "";
  if (identity.kind === "person" && identity.name.trim()) return identity.name.trim();
  if (identity.kind === "key" && identity.name.trim()) return identity.name.trim();
  return "";
}

export async function resolveActor(request: Request, typedName: unknown): Promise<string> {
  const typed = cleanName(typedName);
  if (typed) return typed;
  return optionalSignedInName(request);
}
