alter table grant_work add column if not exists pdf_draft_link text not null default '';

create table if not exists needed_items (
  stage text not null,
  id text not null,
  grant_id text not null,
  text text not null,
  assignee text not null default '',
  done boolean not null default false,
  seeded boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  primary key (stage, id)
);

create index if not exists needed_items_stage_grant_idx on needed_items (stage, grant_id);

create table if not exists pdf_files (
  stage text not null,
  grant_id text not null,
  filename text not null,
  content_type text not null,
  bytes bytea not null,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  primary key (stage, grant_id)
);
