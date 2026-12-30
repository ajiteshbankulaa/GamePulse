create table analyst_access (
    scope text not null references projects(scope) on delete cascade,
    github_id bigint not null check (github_id > 0),
    granted_at timestamptz not null default now(),
    primary key(scope,github_id)
);
