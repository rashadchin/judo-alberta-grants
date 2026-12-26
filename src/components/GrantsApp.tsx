"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ALBERTA_GAMES_NOTE,
  POLICY_NOTE,
  SNAPSHOT_NOTE,
  WEM_CALLOUT,
  grants,
  pastGrants,
  portals,
} from "@/lib/catalog";
import { compareDeadlines, deadlineInfo, deadlineText } from "@/lib/deadlines";
import { openablePdfHref } from "@/lib/links";
import {
  ASSIGNEES,
  FITS,
  LEVELS,
  PRIMARY_STATUSES,
  PURPOSES,
  STATUSES,
  type ActivityItem,
  type ChecklistItem,
  type Fit,
  type GrantRecord,
  type Level,
  type NeededItem,
  type Purpose,
  type Status,
  type WorkState,
} from "@/lib/types";

const NAME_KEY = "ja-grants-name";
const SUGGESTED_NAMES = ["Rashad", "Caleb", "Kayla", "Brett"];

type BoardPayload = {
  work: Record<string, WorkState>;
  needed: NeededItem[];
  checklist: ChecklistItem[];
  activity: ActivityItem[];
  signedInName: string;
};

function fitClass(fit: Fit) {
  if (fit === "Fit") return "fit";
  if (fit === "Possible") return "possible";
  return "no";
}

function matchesQuery(grant: GrantRecord, query: string) {
  if (!query) return true;
  const hay = `${grant.id} ${grant.program} ${grant.funder} ${grant.level} ${grant.fit} ${grant.purposes.join(" ")} ${grant.deadlineLabel} ${grant.pastCycle} ${grant.draftsOnFile ?? ""} ${grant.declinedNote ?? ""} ${grant.recurringRenewal ? "recurring renewal do not double-apply" : ""}`.toLowerCase();
  return hay.includes(query);
}

export function GrantsApp() {
  const [view, setView] = useState<"board" | "table" | "deadlines" | "confirm" | "portals">("board");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<Level | "All">("All");
  const [fit, setFit] = useState<Fit | "All">("All");
  const [purpose, setPurpose] = useState<Purpose | "All">("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [customName, setCustomName] = useState("");
  const [signedInName, setSignedInName] = useState("");
  const [work, setWork] = useState<Record<string, WorkState>>({});
  const [needed, setNeeded] = useState<NeededItem[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadBoard() {
    const response = await fetch("/api/state");
    const data = (await response.json()) as BoardPayload & { error?: string };
    if (!response.ok) throw new Error(data.error || "Could not load the board.");
    setWork(data.work);
    setNeeded(data.needed);
    setChecklist(data.checklist);
    setActivity(data.activity);
    setSignedInName(data.signedInName || "");
    return data;
  }

  useEffect(() => {
    const stored = window.localStorage.getItem(NAME_KEY) ?? "";
    if (stored) setName(stored);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadBoard()
      .then((data) => {
        if (cancelled) return;
        if (!window.localStorage.getItem(NAME_KEY) && data.signedInName) {
          setName(data.signedInName);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the board.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function chooseName(next: string) {
    const cleaned = next.replace(/\s+/g, " ").trim().slice(0, 60);
    setName(cleaned);
    if (cleaned) window.localStorage.setItem(NAME_KEY, cleaned);
    else window.localStorage.removeItem(NAME_KEY);
  }

  function requireName() {
    if (!name) {
      setError("Pick or type your name before saving.");
      return false;
    }
    return true;
  }

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return grants
      .filter((grant) => {
        if (level !== "All" && grant.level !== level) return false;
        if (fit !== "All" && grant.fit !== fit) return false;
        if (purpose !== "All" && !grant.purposes.includes(purpose)) return false;
        return matchesQuery(grant, q);
      })
      .sort(compareDeadlines);
  }, [query, level, fit, purpose]);

  const previous = useMemo(() => {
    const applied = grants.filter((grant) => grant.previouslyApplied);
    return [...applied, ...pastGrants].filter((grant) => matchesQuery(grant, query.trim().toLowerCase()));
  }, [query]);

  const due = useMemo(() => {
    return [
      ...filteredCatalog.filter((grant) => {
        if (!grant.currentlyDue) return false;
        if (grant.fit === "Not eligible") return false;
        const status = work[grant.id]?.status ?? grant.defaultStatus;
        return status !== "Passed";
      }),
    ].sort(compareDeadlines);
  }, [filteredCatalog, work]);

  const eligible = useMemo(() => {
    return filteredCatalog.filter((grant) => grant.fit === "Fit" || grant.fit === "Possible");
  }, [filteredCatalog]);

  const deadlineRows = useMemo(() => {
    return [...filteredCatalog].sort(compareDeadlines);
  }, [filteredCatalog]);

  const selected = selectedId
    ? [...grants, ...pastGrants].find((grant) => grant.id === selectedId) ?? null
    : null;
  const selectedWork = selected ? work[selected.id] : null;
  const selectedNeeded = selected ? needed.filter((item) => item.grantId === selected.id) : [];

  async function saveSelected(next: { status: Status; owner: string; notes: string }) {
    if (!selected || !requireName()) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/grants/${selected.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actor: name, ...next }),
      });
      const data = (await response.json()) as { work?: WorkState; error?: string };
      if (!response.ok || !data.work) throw new Error(data.error || "Could not save this update.");
      setWork((current) => ({ ...current, [data.work!.grantId]: data.work! }));
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save this update.");
    } finally {
      setSaving(false);
    }
  }

  async function savePdf(link: string) {
    if (!selected || !requireName()) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/grants/${selected.id}/pdf`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actor: name, pdfDraftLink: link }),
      });
      const data = (await response.json()) as { work?: WorkState; error?: string };
      if (!response.ok || !data.work) throw new Error(data.error || "Could not save this PDF draft link.");
      setWork((current) => ({ ...current, [data.work!.grantId]: data.work! }));
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save this PDF draft link.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadPdf(file: File) {
    if (!selected || !requireName()) return;
    setSaving(true);
    setError("");
    try {
      const form = new FormData();
      form.set("actor", name);
      form.set("file", file);
      const response = await fetch(`/api/grants/${selected.id}/pdf`, { method: "POST", body: form });
      const data = (await response.json()) as { work?: WorkState; error?: string };
      if (!response.ok || !data.work) throw new Error(data.error || "Could not save this PDF draft.");
      setWork((current) => ({ ...current, [data.work!.grantId]: data.work! }));
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save this PDF draft.");
    } finally {
      setSaving(false);
    }
  }

  async function addNeededItem(text: string, assignee: string) {
    if (!selected || !requireName()) return;
    setError("");
    try {
      const response = await fetch(`/api/grants/${selected.id}/needed`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actor: name, text, assignee }),
      });
      const data = (await response.json()) as { item?: NeededItem; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "Could not add this needed item.");
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not add this needed item.");
    }
  }

  async function updateNeededItem(item: NeededItem, patch: Partial<Pick<NeededItem, "text" | "assignee" | "done">>) {
    if (!requireName()) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/needed/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actor: name, ...patch }),
      });
      const data = (await response.json()) as { item?: NeededItem; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "Could not update this needed item.");
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update this needed item.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCheck(item: ChecklistItem) {
    if (!requireName()) return;
    setError("");
    try {
      const response = await fetch("/api/checklist", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId: item.id, checked: !item.checked, actor: name }),
      });
      const data = (await response.json()) as { item?: ChecklistItem; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "Could not save this checklist item.");
      setChecklist((current) => current.map((entry) => (entry.id === data.item!.id ? data.item! : entry)));
      await loadBoard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save this checklist item.");
    }
  }

  return (
    <div className="shell">
      <header className="hero">
        <p className="kicker">Alberta Kodokan Black Belt Association</p>
        <h1>Judo Alberta Grants</h1>
        <p>
          Organize, track, and collaborate on grant opportunities. Anyone with the link can open this
          board. Pick or type your name when you update a status, needed item, or PDF draft. Facts
          include the Dec 26, 2026 records audit.
        </p>
        <div className="belt" />
      </header>

      <p className="jump">
        <a href="#board-main">Jump to the grants board</a>
      </p>

      <div className="notes">
        <p className="note">{SNAPSHOT_NOTE}</p>
        <p className="note">{ALBERTA_GAMES_NOTE}</p>
        <p className="note">{POLICY_NOTE}</p>
      </div>

      <section className="callout">
        <div>
          <strong>{WEM_CALLOUT.title}</strong>
          <strong className="flag">{WEM_CALLOUT.flag}</strong>
        </div>
        <p>{WEM_CALLOUT.body}</p>
      </section>

      <section className="namebar">
        <label htmlFor="actor-name">Working as</label>
        {SUGGESTED_NAMES.map((person) => (
          <button
            key={person}
            type="button"
            className={`chip ${name === person ? "active" : ""}`}
            onClick={() => chooseName(person)}
          >
            {person}
          </button>
        ))}
        {signedInName ? (
          <button
            type="button"
            className={`chip ${name === signedInName ? "active" : ""}`}
            onClick={() => chooseName(signedInName)}
          >
            Use Grok Bot name
          </button>
        ) : null}
        <input
          id="actor-name"
          value={customName}
          placeholder="Type a name"
          onChange={(event) => setCustomName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              chooseName(customName);
              setCustomName("");
            }
          }}
        />
        <button
          type="button"
          className="ghost"
          onClick={() => {
            chooseName(customName);
            setCustomName("");
          }}
        >
          Save name
        </button>
        <span className="muted">{name ? `Updates will be saved as ${name}.` : "Choose a name to save updates."}</span>
      </section>

      <section className="toolbar">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search grants"
          aria-label="Search grants"
        />
        <label>
          Level
          <select value={level} onChange={(event) => setLevel(event.target.value as Level | "All")}>
            <option>All</option>
            {LEVELS.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Fit
          <select value={fit} onChange={(event) => setFit(event.target.value as Fit | "All")}>
            <option>All</option>
            {FITS.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Purpose
          <select value={purpose} onChange={(event) => setPurpose(event.target.value as Purpose | "All")}>
            <option>All</option>
            {PURPOSES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </section>

      <div className="tabs" id="board-main">
        {(
          [
            ["board", "Board"],
            ["table", "All 35 listings"],
            ["deadlines", "Deadlines"],
            ["confirm", "Items to confirm"],
            ["portals", "Portals"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`tab ${view === id ? "active" : ""}`}
            onClick={() => setView(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? <p className="error">{error}</p> : null}

      {view === "board" ? (
        <div className="board">
          <section className="column">
            <h2>Previously Applied</h2>
            <p className="hint">Previously applied listings, plus past awards and recurring records outside the 35. Recurring renewals are tagged so JA does not apply twice.</p>
            <div className="stack">
              {previous.map((grant) => (
                <GrantCard
                  key={grant.id}
                  grant={grant}
                  work={work[grant.id]}
                  needed={needed.filter((item) => item.grantId === grant.id)}
                  onOpen={() => setSelectedId(grant.id)}
                />
              ))}
            </div>
          </section>
          <section className="column">
            <h2>Currently Due</h2>
            <p className="hint">Fit and Possible grants, soonest deadline first, with days remaining.</p>
            <div className="stack">
              {due.map((grant) => (
                <GrantCard
                  key={grant.id}
                  grant={grant}
                  work={work[grant.id]}
                  needed={needed.filter((item) => item.grantId === grant.id)}
                  onOpen={() => setSelectedId(grant.id)}
                />
              ))}
            </div>
          </section>
          <section className="column">
            <h2>Eligible by Purpose</h2>
            <p className="hint">Fit and Possible listings, grouped by Athletes, Events, and Operations.</p>
            {PURPOSES.filter((item) => purpose === "All" || purpose === item).map((group) => {
              const items = eligible.filter((grant) => grant.purposes.includes(group));
              return (
                <div key={group}>
                  <p className="group-title">{group}</p>
                  <div className="stack">
                    {items.map((grant) => (
                      <GrantCard
                        key={`${group}-${grant.id}`}
                        grant={grant}
                        work={work[grant.id]}
                        needed={needed.filter((item) => item.grantId === grant.id)}
                        onOpen={() => setSelectedId(grant.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      ) : null}

      {view === "table" || view === "deadlines" ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Program</th>
                <th>Deadline</th>
                <th>Countdown</th>
                <th>Fit</th>
                <th>Status</th>
                <th>PDF draft</th>
                <th>Needed</th>
              </tr>
            </thead>
            <tbody>
              {(view === "deadlines" ? deadlineRows : filteredCatalog).map((grant) => {
                const info = deadlineInfo(grant);
                const openNeeded = needed.filter((item) => item.grantId === grant.id && !item.done).length;
                return (
                  <tr key={grant.id} className={`urgency-${info.urgency}`} onClick={() => setSelectedId(grant.id)}>
                    <td>{grant.id}</td>
                    <td>
                      <strong>{grant.program}</strong>
                      <div className="meta">{grant.funder}</div>
                      {grant.recurringRenewal ? <div className="meta">Recurring renewal - do not double-apply</div> : null}
                    </td>
                    <td>
                      {deadlineText(grant)}
                    </td>
                    <td>{info.countdownLabel}</td>
                    <td>{grant.fit}</td>
                    <td>{work[grant.id]?.status ?? grant.defaultStatus}</td>
                    <td>{work[grant.id]?.pdfDraftLink ? "PDF draft set" : "No PDF draft yet"}</td>
                    <td>{openNeeded} open</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {view === "confirm" ? (
        <section className="panel">
          <h2>Items to Confirm with Caleb / Treasurer</h2>
          <p className="muted">Check items off as they are confirmed. Checks stay saved for the next visit.</p>
          {checklist.map((item) => (
            <label key={item.id} className="check">
              <input type="checkbox" checked={item.checked} onChange={() => toggleCheck(item)} />
              <span>
                {item.text}
                {item.checked && item.checkedBy ? (
                  <span className="meta"> Checked by {item.checkedBy}</span>
                ) : null}
              </span>
            </label>
          ))}
        </section>
      ) : null}

      {view === "portals" ? (
        <section className="panel">
          <h2>Portal accounts</h2>
          <p className="muted">Portal names and status only. No login details are stored here.</p>
          <div className="stack">
            {portals.map((portal) => (
              <article key={portal.name} className="card" style={{ cursor: "default" }}>
                <h3>{portal.name}</h3>
                <p className="meta">{portal.status}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="panel activity">
        <h2>Recent updates</h2>
        {activity.length === 0 ? <p className="muted">No saved updates yet.</p> : null}
        <div className="stack">
          {activity.map((item) => (
            <p key={item.id} className="meta">
              {item.actor}: {item.summary}
            </p>
          ))}
        </div>
      </section>

      {selected && selectedWork ? (
        <GrantDrawer
          grant={selected}
          work={selectedWork}
          needed={selectedNeeded}
          saving={saving || busy}
          onClose={() => setSelectedId(null)}
          onSave={saveSelected}
          onSavePdf={savePdf}
          onUploadPdf={uploadPdf}
          onAddNeeded={addNeededItem}
          onUpdateNeeded={updateNeededItem}
        />
      ) : null}
    </div>
  );
}

function GrantCard({
  grant,
  work,
  needed,
  onOpen,
}: {
  grant: GrantRecord;
  work?: WorkState;
  needed: NeededItem[];
  onOpen: () => void;
}) {
  const info = deadlineInfo(grant);
  const href = work?.pdfDraftLink ? openablePdfHref(work.pdfDraftLink) : null;
  const openNeeded = needed.filter((item) => !item.done).length;
  return (
    <article className={`card urgency-${info.urgency}`}>
      <button type="button" className="card-open" onClick={onOpen}>
        <h3>
          {grant.id}: {grant.program}
        </h3>
        <div className="meta">
          {grant.funder} · {deadlineText(grant)}
        </div>
        <div className="badges">
          <span className={`badge ${fitClass(grant.fit)}`}>{grant.fit}</span>
          <span className={`badge status-${(work?.status ?? grant.defaultStatus).replace(/\s+/g, "-")}`}>
            {work?.status ?? grant.defaultStatus}
          </span>
          <span className={`badge urgency-${info.urgency}`}>{info.countdownLabel}</span>
          {grant.deadlineConfirm ? <span className="badge confirm">to confirm</span> : null}
          {grant.outsideCatalog ? <span className="badge outside">Outside the 35</span> : null}
          {grant.previouslyApplied && !grant.outsideCatalog ? <span className="badge">Previously applied</span> : null}
          {grant.recurringRenewal ? <span className="badge renewal">Recurring renewal - do not double-apply</span> : null}
          <span className="badge">{openNeeded} needed</span>
        </div>
      </button>
      <div className="pdf-row">
        {work?.pdfDraftLink ? (
          href ? (
            <a className="ghost" href={href} target="_blank" rel="noreferrer">
              Open PDF Draft
            </a>
          ) : (
            <span className="meta">PDF path: {work.pdfDraftLink}</span>
          )
        ) : (
          <span className="meta">No PDF draft yet</span>
        )}
      </div>
    </article>
  );
}

function GrantDrawer({
  grant,
  work,
  needed,
  saving,
  onClose,
  onSave,
  onSavePdf,
  onUploadPdf,
  onAddNeeded,
  onUpdateNeeded,
}: {
  grant: GrantRecord;
  work: WorkState;
  needed: NeededItem[];
  saving: boolean;
  onClose: () => void;
  onSave: (next: { status: Status; owner: string; notes: string }) => void;
  onSavePdf: (link: string) => void;
  onUploadPdf: (file: File) => void;
  onAddNeeded: (text: string, assignee: string) => void;
  onUpdateNeeded: (item: NeededItem, patch: Partial<Pick<NeededItem, "text" | "assignee" | "done">>) => void;
}) {
  const [status, setStatus] = useState<Status>(work.status);
  const [owner, setOwner] = useState(work.owner);
  const [notes, setNotes] = useState(work.notes);
  const [pdfLink, setPdfLink] = useState(work.pdfDraftLink);
  const [neededText, setNeededText] = useState("");
  const [neededAssignee, setNeededAssignee] = useState("Caleb");
  const info = deadlineInfo(grant);
  const href = openablePdfHref(work.pdfDraftLink);

  useEffect(() => {
    setStatus(work.status);
    setOwner(work.owner);
    setNotes(work.notes);
    setPdfLink(work.pdfDraftLink);
  }, [work]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
        <p className="kicker" style={{ color: "var(--gold)", marginTop: 12 }}>
          {grant.id}
          {grant.outsideCatalog ? " · Outside the 35" : ""}
        </p>
        <h2>{grant.program}</h2>
        <p className="meta">
          {grant.funder} · {grant.level}
        </p>
        <div className="badges">
          <span className={`badge ${fitClass(grant.fit)}`}>{grant.fit}</span>
          <span className={`badge urgency-${info.urgency}`}>{info.countdownLabel}</span>
          {grant.flags.map((flag) => (
            <span key={flag} className="badge">
              {flag}
            </span>
          ))}
          {grant.recurringRenewal ? <span className="badge renewal">Recurring renewal - do not double-apply</span> : null}
        </div>
        <p>{grant.details}</p>
        {grant.draftsOnFile ? (
          <p>
            <strong>Drafts on file:</strong> {grant.draftsOnFile}
          </p>
        ) : null}
        {grant.declinedNote ? (
          <p>
            <strong>Declined or unconfirmed:</strong> {grant.declinedNote}
          </p>
        ) : null}
        <p>
          <strong>Amount:</strong> {grant.amount}
        </p>
        <p>
          <strong>Fit:</strong> {grant.fitNote}
        </p>
        <p>
          <strong>Deadline:</strong> {deadlineText(grant)}
        </p>
        <p>
          <strong>Countdown:</strong> {info.countdownLabel}
        </p>
        <p>
          <strong>Past cycle:</strong> {grant.pastCycle}
        </p>
        <p>
          <strong>Portal:</strong> {grant.portal}. {grant.portalStatus}
        </p>
        <p>
          <strong>Next step:</strong> {grant.nextStep}
        </p>
        {grant.link ? (
          <p className="funder-link">
            <a href={grant.link} target="_blank" rel="noreferrer">
              Official funder page
            </a>
          </p>
        ) : (
          <p className="muted">No official funder link is recorded for this past grant.</p>
        )}

        <div className="field">
          <label>Status</label>
          <div className="status-picks">
            {PRIMARY_STATUSES.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip ${status === item ? "active" : ""}`}
                onClick={() => setStatus(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <label htmlFor="status">Other status</label>
          <select id="status" value={status} onChange={(event) => setStatus(event.target.value as Status)}>
            {STATUSES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="owner">Owner</label>
          <input
            id="owner"
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
            placeholder="Assign an owner"
            list="owner-names"
          />
          <datalist id="owner-names">
            {SUGGESTED_NAMES.map((person) => (
              <option key={person} value={person} />
            ))}
            <option value="Finance" />
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="pdf-link">Application PDF Draft</label>
          <input
            id="pdf-link"
            value={pdfLink}
            onChange={(event) => setPdfLink(event.target.value)}
            placeholder="Paste a URL or file path"
          />
          <div className="pdf-row">
            {work.pdfDraftLink ? (
              href ? (
                <a className="primary" href={href} target="_blank" rel="noreferrer">
                  Open PDF Draft
                </a>
              ) : (
                <span className="meta">Saved path: {work.pdfDraftLink}</span>
              )
            ) : (
              <span className="meta">No PDF draft yet</span>
            )}
            <button type="button" className="ghost" disabled={saving} onClick={() => onSavePdf(pdfLink)}>
              Save PDF link
            </button>
          </div>
          <input
            type="file"
            accept="application/pdf"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadPdf(file);
            }}
          />
        </div>

        <div className="field">
          <label>What is needed by whom</label>
          <div className="stack">
            {needed.map((item) => (
              <NeededRow key={item.id} item={item} onUpdate={onUpdateNeeded} />
            ))}
          </div>
          <input
            value={neededText}
            onChange={(event) => setNeededText(event.target.value)}
            placeholder="Add what is needed"
          />
          <div className="pdf-row">
            <label htmlFor="needed-assignee">Needed by</label>
            <input
              id="needed-assignee"
              value={neededAssignee}
              onChange={(event) => setNeededAssignee(event.target.value)}
              placeholder="Caleb, Finance, Kayla, Rashad, or custom"
              list="assignee-names"
            />
            <datalist id="assignee-names">
              {ASSIGNEES.map((person) => (
                <option key={person} value={person} />
              ))}
            </datalist>
            <button
              type="button"
              className="ghost"
              disabled={saving}
              onClick={() => {
                if (!neededText.trim()) return;
                onAddNeeded(neededText, neededAssignee);
                setNeededText("");
              }}
            >
              {saving ? "Saving" : "Add needed item"}
            </button>
          </div>
        </div>

        {work.updatedBy ? (
          <p className="meta">
            Last saved by {work.updatedBy}
            {work.updatedAt ? ` on ${new Date(work.updatedAt).toLocaleString()}` : ""}
          </p>
        ) : null}
        <div className="actions">
          <button
            type="button"
            className="primary"
            disabled={saving}
            onClick={() => onSave({ status, owner, notes })}
          >
            {saving ? "Saving" : "Save update"}
          </button>
        </div>
      </aside>
    </div>
  );
}

function NeededRow({
  item,
  onUpdate,
}: {
  item: NeededItem;
  onUpdate: (item: NeededItem, patch: Partial<Pick<NeededItem, "text" | "assignee" | "done">>) => void;
}) {
  const [text, setText] = useState(item.text);
  const [assignee, setAssignee] = useState(item.assignee);

  useEffect(() => {
    setText(item.text);
    setAssignee(item.assignee);
  }, [item]);

  return (
    <div className="needed-row">
      <label className="check">
        <input
          type="checkbox"
          checked={item.done}
          aria-label={item.done ? `Mark open: ${item.text}` : `Mark done: ${item.text}`}
          onChange={() => onUpdate(item, { done: !item.done })}
        />
        <span className="muted">{item.done ? "Done" : "Open"}</span>
      </label>
      <textarea
        rows={2}
        value={text}
        aria-label={`What is needed: ${item.text}`}
        onChange={(event) => setText(event.target.value)}
      />
      <input
        value={assignee}
        aria-label={`Needed by for ${item.text}`}
        onChange={(event) => setAssignee(event.target.value)}
        list="assignee-names"
      />
      <button type="button" className="ghost" onClick={() => onUpdate(item, { text, assignee })}>
        Save
      </button>
    </div>
  );
}
