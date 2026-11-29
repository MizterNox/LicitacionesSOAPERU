-- Additive migration. Does not expose records to the browser or change permissions.
create unique index if not exists records_user_supabase_subject
on licitlens.records ((data->>'supabase_user_id'))
where collection = 'users' and data->>'supabase_user_id' is not null;
