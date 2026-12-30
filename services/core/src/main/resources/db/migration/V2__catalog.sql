alter table events add column version integer not null default 1;
create index metric_window on events(scope,name,version,occurred);

create table projects (
  scope text primary key,
  slug text not null unique,
  write_digest text not null unique,
  created_at timestamptz not null default now()
);
create table definitions (
  scope text not null,
  name text not null,
  version integer not null check(version between 1 and 100),
  definition jsonb not null,
  created_at timestamptz not null default now(),
  primary key(scope,name,version)
);
insert into definitions(scope,name,version,definition)
select scope, name, 1, jsonb_build_object('name',name,'version',1,'properties',props::jsonb)
from (values ('demo/city/synthetic'),('demo/other/synthetic')) as demos(scope)
cross join (values
    ('session_started','{}'),
    ('tutorial_skipped','{}'),
    ('tutorial_step_completed','{"step":{"type":"integer","min":1,"max":1}}'),
    ('attack_resolved','{"success":{"type":"boolean"}}')
) as templates(name,props);

create table project_audit (
  scope text not null, action text not null, created_at timestamptz not null default now()
);
