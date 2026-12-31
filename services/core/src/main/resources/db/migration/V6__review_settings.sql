create table review_settings (
    scope text primary key references projects(scope) on delete cascade,
    config jsonb not null
);
