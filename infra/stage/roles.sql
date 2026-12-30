\getenv migrator_password MIGRATOR_PASSWORD
\getenv app_password APP_PASSWORD
create role analyst nologin;
create role migrator login password :'migrator_password';
create role pulse_app login password :'app_password';
revoke all on database pulse from public;
grant connect on database pulse to migrator, pulse_app;
revoke all on schema public from public;
grant usage,create on schema public to migrator;
grant usage on schema public to pulse_app;
