begin;
grant select,insert,delete on events, definitions, conflicts, project_audit to pulse_app;
grant select,insert,update,delete on inbox, projects to pulse_app;
grant select,insert,delete on analyst_access to pulse_app;
commit;
revoke delete on cohort_days, review_settings from pulse_app;
grant select,insert,update on cohort_days to pulse_app;
grant select,insert,update on review_settings to pulse_app;
