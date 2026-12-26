import { getIdentity } from "../../cursor/identity";
import { catalogById, grants, pastGrants } from "./catalog";
import { checklistItems } from "./checklist";
import { sql } from "./db";
import { cleanPdfLink } from "./links";
import { neededSeed } from "./needed-seed";
import {
  STATUSES,
  type ActivityItem,
  type ChecklistItem,
  type NeededItem,
  type Status,
  type WorkState,
} from "./types";

type WorkRow = {
  grant_id: string;
  status: string;
  owner: string;
  notes: string;
  pdf_draft_link: string;
  updated_at: Date | string | null;
  updated_by: string;
};

type NeededRow = {
  id: string;
  grant_id: string;
  text: string;
  assignee: string;
  done: boolean;
  seeded: boolean;
  updated_at: Date | string | null;
  updated_by: string;
};

type ChecklistRow = {
  item_id: string;
  checked: boolean;
  checked_by: string;
  checked_at: Date | string | null;
};

type ActivityRow = {
  id: number | string;
  grant_id: string | null;
  kind: string;
  summary: string;
  actor: string;
  created_at: Date | string;
};

const LEGACY_STATUS: Record<string, Status> = {
  Researching: "In-Progress",
  Drafting: "Draft",
  Submitted: "Sent",
};

export const MAX_NEEDED_PER_GRANT = 40;
const MAX_ACTIVITY_ROWS = 200;

async function recordActivity(
  stage: string,
  grantId: string | null,
  kind: string,
  summary: string,
  actor: string,
): Promise<void> {
  await sql(
    "insert into activity (stage, grant_id, kind, summary, actor) values ($1, $2, $3, $4, $5)",
    [stage, grantId, kind, summary, actor],
  );
  await sql(
    `delete from activity
     where stage = $1
       and id not in (
         select id from (
           select id from activity where stage = $1 order by created_at desc, id desc limit $2
         ) recent
       )`,
    [stage, MAX_ACTIVITY_ROWS],
  );
}

function asIso(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function normalizeStatus(value: string): Status | null {
  if ((STATUSES as readonly string[]).includes(value)) return value as Status;
  return LEGACY_STATUS[value] ?? null;
}

export async function stageOf(request: Request): Promise<string> {
  if (!(process.env.CURSOR_APP_ID ?? "").trim()) return "local";
  const identity = await getIdentity(request);
  if (identity.verified) return identity.stage;
  return "published";
}

function emptyWork(grantId: string, status: Status): WorkState {
  return {
    grantId,
    status,
    owner: "",
    notes: "",
    pdfDraftLink: "",
    updatedAt: null,
    updatedBy: "",
  };
}

export async function loadWorkMap(stage: string): Promise<Record<string, WorkState>> {
  const workRows = await sql<WorkRow>(
    "select grant_id, status, owner, notes, pdf_draft_link, updated_at, updated_by from grant_work where stage = $1",
    [stage],
  );
  const work: Record<string, WorkState> = {};
  for (const record of [...grants, ...pastGrants]) {
    work[record.id] = emptyWork(record.id, record.defaultStatus);
  }
  for (const row of workRows) {
    const status = normalizeStatus(row.status);
    if (!catalogById.has(row.grant_id) || !status) continue;
    work[row.grant_id] = {
      grantId: row.grant_id,
      status,
      owner: row.owner,
      notes: row.notes,
      pdfDraftLink: row.pdf_draft_link ?? "",
      updatedAt: asIso(row.updated_at),
      updatedBy: row.updated_by,
    };
  }
  return work;
}

export async function loadNeeded(stage: string, grantId?: string): Promise<NeededItem[]> {
  const rows = grantId
    ? await sql<NeededRow>(
        "select id, grant_id, text, assignee, done, seeded, updated_at, updated_by from needed_items where stage = $1 and grant_id = $2",
        [stage, grantId],
      )
    : await sql<NeededRow>(
        "select id, grant_id, text, assignee, done, seeded, updated_at, updated_by from needed_items where stage = $1",
        [stage],
      );
  const saved = new Map(rows.map((row) => [row.id, row]));
  const items: NeededItem[] = [];
  for (const seed of neededSeed) {
    if (grantId && seed.grantId !== grantId) continue;
    const row = saved.get(seed.id);
    items.push({
      id: seed.id,
      grantId: seed.grantId,
      text: row?.text ?? seed.text,
      assignee: row?.assignee ?? seed.assignee,
      done: Boolean(row?.done),
      seeded: true,
      updatedAt: asIso(row?.updated_at ?? null),
      updatedBy: row?.updated_by ?? "",
    });
    saved.delete(seed.id);
  }
  for (const row of saved.values()) {
    if (grantId && row.grant_id !== grantId) continue;
    if (!catalogById.has(row.grant_id)) continue;
    items.push({
      id: row.id,
      grantId: row.grant_id,
      text: row.text,
      assignee: row.assignee,
      done: Boolean(row.done),
      seeded: Boolean(row.seeded),
      updatedAt: asIso(row.updated_at),
      updatedBy: row.updated_by,
    });
  }
  return items;
}

export async function loadBoard(stage: string): Promise<{
  work: Record<string, WorkState>;
  needed: NeededItem[];
  checklist: ChecklistItem[];
  activity: ActivityItem[];
}> {
  const work = await loadWorkMap(stage);
  const needed = await loadNeeded(stage);
  const checkRows = await sql<ChecklistRow>(
    "select item_id, checked, checked_by, checked_at from checklist_state where stage = $1",
    [stage],
  );
  const checked = new Map(checkRows.map((row) => [row.item_id, row]));
  const checklist = checklistItems.map((item) => {
    const row = checked.get(item.id);
    return {
      id: item.id,
      text: item.text,
      checked: Boolean(row?.checked),
      checkedBy: row?.checked_by ?? "",
      checkedAt: asIso(row?.checked_at ?? null),
    };
  });
  const activityRows = await sql<ActivityRow>(
    "select id, grant_id, kind, summary, actor, created_at from activity where stage = $1 order by created_at desc limit 40",
    [stage],
  );
  const activity = activityRows.map((row) => ({
    id: Number(row.id),
    grantId: row.grant_id,
    kind: row.kind,
    summary: row.summary,
    actor: row.actor,
    createdAt: asIso(row.created_at) ?? new Date().toISOString(),
  }));
  return { work, needed, checklist, activity };
}

async function currentWork(stage: string, grantId: string): Promise<WorkState> {
  const map = await loadWorkMap(stage);
  const work = map[grantId];
  if (!work) throw new Error("Unknown grant");
  return work;
}

export async function saveWork(input: {
  stage: string;
  grantId: string;
  status?: Status;
  owner?: string;
  notes?: string;
  pdfDraftLink?: string;
  actor: string;
}): Promise<WorkState> {
  const record = catalogById.get(input.grantId);
  if (!record) throw new Error("Unknown grant");
  const current = await currentWork(input.stage, input.grantId);
  const next: WorkState = {
    grantId: input.grantId,
    status: input.status ?? current.status,
    owner: input.owner ?? current.owner,
    notes: input.notes ?? current.notes,
    pdfDraftLink: input.pdfDraftLink ?? current.pdfDraftLink,
    updatedAt: new Date().toISOString(),
    updatedBy: input.actor,
  };
  await sql(
    `insert into grant_work (stage, grant_id, status, owner, notes, pdf_draft_link, updated_at, updated_by)
     values ($1, $2, $3, $4, $5, $6, now(), $7)
     on conflict (stage, grant_id) do update set
       status = excluded.status,
       owner = excluded.owner,
       notes = excluded.notes,
       pdf_draft_link = excluded.pdf_draft_link,
       updated_at = now(),
       updated_by = excluded.updated_by`,
    [input.stage, input.grantId, next.status, next.owner, next.notes, next.pdfDraftLink, input.actor],
  );
  const summary = input.pdfDraftLink !== undefined && input.status === undefined && input.owner === undefined && input.notes === undefined
    ? `${record.program}: PDF draft ${next.pdfDraftLink ? "link saved" : "cleared"}`
    : `${record.program}: ${next.status}${next.owner ? `, owner ${next.owner}` : ""}`;
  await recordActivity(input.stage, input.grantId, "work", summary, input.actor);
  return next;
}

export async function savePdfLink(input: {
  stage: string;
  grantId: string;
  pdfDraftLink: string;
  actor: string;
}): Promise<WorkState> {
  const link = cleanPdfLink(input.pdfDraftLink);
  return saveWork({ ...input, pdfDraftLink: link });
}

export async function savePdfFile(input: {
  stage: string;
  grantId: string;
  filename: string;
  contentType: string;
  bytes: Buffer;
  actor: string;
}): Promise<WorkState> {
  if (!catalogById.has(input.grantId)) throw new Error("Unknown grant");
  await sql(
    `insert into pdf_files (stage, grant_id, filename, content_type, bytes, updated_at, updated_by)
     values ($1, $2, $3, $4, $5, now(), $6)
     on conflict (stage, grant_id) do update set
       filename = excluded.filename,
       content_type = excluded.content_type,
       bytes = excluded.bytes,
       updated_at = now(),
       updated_by = excluded.updated_by`,
    [input.stage, input.grantId, input.filename, input.contentType, input.bytes, input.actor],
  );
  return savePdfLink({
    stage: input.stage,
    grantId: input.grantId,
    pdfDraftLink: `/api/grants/${encodeURIComponent(input.grantId)}/pdf/file`,
    actor: input.actor,
  });
}

export async function loadPdfFile(stage: string, grantId: string): Promise<{
  filename: string;
  contentType: string;
  bytes: Buffer;
} | null> {
  const rows = await sql<{ filename: string; content_type: string; bytes: Buffer | Uint8Array }>(
    "select filename, content_type, bytes from pdf_files where stage = $1 and grant_id = $2",
    [stage, grantId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    filename: row.filename,
    contentType: row.content_type,
    bytes: Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes),
  };
}

export async function addNeeded(input: {
  stage: string;
  grantId: string;
  text: string;
  assignee: string;
  actor: string;
}): Promise<NeededItem> {
  if (!catalogById.has(input.grantId)) throw new Error("Unknown grant");
  const existing = await loadNeeded(input.stage, input.grantId);
  if (existing.length >= MAX_NEEDED_PER_GRANT) {
    throw new Error("NEEDED_LIMIT");
  }
  const id = `need-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await sql(
    `insert into needed_items (stage, id, grant_id, text, assignee, done, seeded, updated_at, updated_by)
     values ($1, $2, $3, $4, $5, false, false, now(), $6)`,
    [input.stage, id, input.grantId, input.text, input.assignee, input.actor],
  );
  await recordActivity(
    input.stage,
    input.grantId,
    "needed",
    `Needed by ${input.assignee}: ${input.text}`,
    input.actor,
  );
  return {
    id,
    grantId: input.grantId,
    text: input.text,
    assignee: input.assignee,
    done: false,
    seeded: false,
    updatedAt: new Date().toISOString(),
    updatedBy: input.actor,
  };
}

export async function updateNeeded(input: {
  stage: string;
  id: string;
  text?: string;
  assignee?: string;
  done?: boolean;
  actor: string;
}): Promise<NeededItem> {
  const existing = (await loadNeeded(input.stage)).find((item) => item.id === input.id);
  if (!existing) throw new Error("Unknown needed item");
  const next: NeededItem = {
    ...existing,
    text: input.text ?? existing.text,
    assignee: input.assignee ?? existing.assignee,
    done: input.done ?? existing.done,
    updatedAt: new Date().toISOString(),
    updatedBy: input.actor,
  };
  await sql(
    `insert into needed_items (stage, id, grant_id, text, assignee, done, seeded, updated_at, updated_by)
     values ($1, $2, $3, $4, $5, $6, $7, now(), $8)
     on conflict (stage, id) do update set
       text = excluded.text,
       assignee = excluded.assignee,
       done = excluded.done,
       updated_at = now(),
       updated_by = excluded.updated_by`,
    [input.stage, next.id, next.grantId, next.text, next.assignee, next.done, next.seeded, input.actor],
  );
  await recordActivity(
    input.stage,
    next.grantId,
    "needed",
    `${next.done ? "Done" : "Open"}: ${next.text} (${next.assignee})`,
    input.actor,
  );
  return next;
}

export async function saveChecklist(input: {
  stage: string;
  itemId: string;
  checked: boolean;
  actor: string;
}): Promise<ChecklistItem> {
  const item = checklistItems.find((entry) => entry.id === input.itemId);
  if (!item) throw new Error("Unknown checklist item");
  await sql(
    `insert into checklist_state (stage, item_id, checked, checked_by, checked_at)
     values ($1, $2, $3, $4, case when $3 then now() else null end)
     on conflict (stage, item_id) do update set
       checked = excluded.checked,
       checked_by = excluded.checked_by,
       checked_at = excluded.checked_at`,
    [input.stage, input.itemId, input.checked, input.actor],
  );
  await recordActivity(
    input.stage,
    null,
    "checklist",
    `${input.checked ? "Checked" : "Unchecked"}: ${item.text}`,
    input.actor,
  );
  return {
    id: item.id,
    text: item.text,
    checked: input.checked,
    checkedBy: input.actor,
    checkedAt: input.checked ? new Date().toISOString() : null,
  };
}

export function grantPayload(grantId: string, work: WorkState, needed: NeededItem[]) {
  const grant = catalogById.get(grantId);
  if (!grant) return null;
  return { ...grant, work, needed: needed.filter((item) => item.grantId === grantId) };
}
