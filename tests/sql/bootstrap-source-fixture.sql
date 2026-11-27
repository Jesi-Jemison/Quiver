-- Empty stand-in for the read-only legacy source used by migration 270008.
-- This never reads production. It only supports applying the historical chain.
create schema if not exists swfa;
create table if not exists swfa.events(id text,event_date date,title text,kind text,results_url text);
alter table swfa.events add column if not exists id text,add column if not exists title text,add column if not exists kind text;
