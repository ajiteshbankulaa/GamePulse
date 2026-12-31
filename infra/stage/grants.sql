begin;
grant select,insert,delete on events, definitions, conflicts, project_audit to pulse_app;
grant select,insert,update,delete on inbox, projects to pulse_app;
grant select,insert,delete on analyst_access to pulse_app;
commit;
grant select,insert,update,delete on cohort_days to pulse_app;
grant select,insert,update,delete on review_settings to pulse_app;
