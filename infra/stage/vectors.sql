create extension vector;
create role retriever login;
revoke all on database postgres from public;
grant connect,temporary on database postgres to retriever;
