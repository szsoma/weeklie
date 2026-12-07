-- habit_instances has no updated_at column, so this trigger made every
-- UPDATE on the table fail with: record "new" has no field "updated_at".
drop trigger if exists habit_instances_set_updated_at on public.habit_instances;
