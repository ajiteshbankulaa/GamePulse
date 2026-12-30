create table inbox (
  scope text not null, batch uuid not null, body jsonb not null,
  received timestamptz not null default now(), retry_at timestamptz default now(),
  processed timestamptz, primary key(scope,batch)
);
create index pending on inbox(retry_at) where processed is null;
create table events (
  scope text not null, id uuid not null, session_id uuid not null, server_id uuid not null,
  build text not null, seq int not null, occurred timestamptz not null,
  received timestamptz not null, name text not null, properties jsonb not null,
  primary key(scope,id)
);
create index by_session on events(scope, session_id, occurred);
create index by_time on events(scope, occurred);
create table conflicts(scope text, batch uuid, id uuid, detected timestamptz default now(), primary key(scope,batch,id));
create view release_inputs as
 select build, session_id, occurred, name, properties->>'success' as success
 from events where scope='demo/city/synthetic';
grant select on release_inputs to analyst;
