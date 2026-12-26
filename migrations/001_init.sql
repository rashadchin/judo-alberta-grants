create table if not exists grant_work (
  stage text not null,
  grant_id text not null,
  status text not null,
  owner text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  primary key (stage, grant_id)
);

create table if not exists checklist_state (
  stage text not null,
  item_id text not null,
  checked boolean not null default false,
  checked_by text not null default '',
  checked_at timestamptz,
  primary key (stage, item_id)
);

create table if not exists activity (
  id bigserial primary key,
  stage text not null,
  grant_id text,
  kind text not null,
  summary text not null,
  actor text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists activity_stage_created_idx on activity (stage, created_at desc);
