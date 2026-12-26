# Judo Alberta Grants

Standalone board for Judo Alberta (Alberta Kodokan Black Belt Association) to organize, track, and collaborate on grants.

Anyone with the link can open the board. Updates ask for a name. A Grok Bot sign-in is optional.

## Local run

```bash
npm install
npm run dev
```

Local collaboration data is stored in `.pglite/`. The published app uses its own Postgres database.

## REST API

JA Grants Bot can read and update the board with these endpoints. Writes need an `actor` name.

- `GET /api/grants` lists the 35 listings, soonest deadline first. Add `includePast=1` for past grants outside the 35. Filters: `q`, `level`, `fit`, `purpose`.
- `POST /api/grants` updates a grant. Send `id` or `grantId`, plus any of `status`, `owner`, `notes`, `pdfDraftLink`.
- `GET /api/grants/:id` returns one grant with work state, deadline countdown, and needed items.
- `PATCH /api/grants/:id` updates status, owner, notes, or PDF draft link.
- `GET /api/grants/:id/status` reads status.
- `POST` or `PATCH /api/grants/:id/status` sets status. Primary workflow values: Draft, In-Progress, Pending, Sent. Also Not Started, Passed, Rolling.
- `GET /api/grants/:id/needed` lists needed-by items.
- `POST /api/grants/:id/needed` adds an item with `text` and `assignee`.
- `GET /api/needed/:id` reads one needed item.
- `PATCH /api/needed/:id` edits text, assignee, or done.
- `GET /api/grants/:id/pdf` reads the PDF draft link.
- `POST` or `PATCH /api/grants/:id/pdf` sets a URL or path, or uploads a PDF with multipart `file`.
- `GET /api/grants/:id/pdf/file` opens an uploaded PDF draft.

## Facts

Grant dates, amounts, and outcomes come from the Dec 9, 2026 scan and the Dec 26, 2026 read-only records audit. Unverified items are marked to confirm. Recurring renewals are tagged so JA does not apply twice. Portal names only. No passwords or personal contact details.
