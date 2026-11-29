create schema if not exists licitlens;
revoke all on schema licitlens from public, anon, authenticated;
create table if not exists licitlens.records (
  collection text not null check (collection in ('users','tenders','savedFilters','alertLogs','cronHistory','settings')),
  id text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  primary key (collection,id)
);
create unique index if not exists records_user_email on licitlens.records (lower(data->>'email')) where collection='users';
create unique index if not exists records_user_supabase_subject on licitlens.records ((data->>'supabase_user_id')) where collection='users' and data->>'supabase_user_id' is not null;
alter table licitlens.records enable row level security;
revoke all on licitlens.records from public, anon, authenticated;
