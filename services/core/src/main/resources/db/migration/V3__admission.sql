alter table inbox add column encoded_bytes integer;
-- Estimate legacy receipts once from canonical JSON. Future rows use the wire length.
update inbox set encoded_bytes=octet_length(body::text) where encoded_bytes is null;
alter table inbox alter column encoded_bytes set not null;
create index admission_window on inbox(scope,received) include(encoded_bytes);
