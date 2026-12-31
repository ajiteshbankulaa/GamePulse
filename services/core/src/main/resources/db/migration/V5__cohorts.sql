create table cohort_days (
 scope text references projects(scope) on delete cascade,
 day integer not null, revision bigint not null, observed integer not null,
 summary jsonb not null, synced timestamptz default now(),
 primary key(scope, day)
);
