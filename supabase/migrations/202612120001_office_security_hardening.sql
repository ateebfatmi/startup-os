-- Harden office_objects database constraints and prevent unbounded layout object creation (DoS protection).

alter table public.office_objects drop constraint if exists office_objects_interaction_safe;
alter table public.office_objects
  add constraint office_objects_interaction_safe check (
    interaction is null
    or (
      jsonb_typeof(interaction) = 'object'
      and interaction->>'kind' in ('projects', 'meeting', 'whiteboard', 'focus', 'ai_assistant', 'arcade', 'embed')
      and (
        not (interaction ? 'embedUrl')
        or (
          char_length(interaction->>'embedUrl') between 9 and 2048
          and (interaction->>'embedUrl') ~* '^https://[^\\s/@]+(?:/.*)?$'
        )
      )
    )
  ) not valid;

create or replace function public.enforce_office_object_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.office_layout_id::text, 0));

  select count(*) into existing_count
  from public.office_objects
  where office_layout_id = new.office_layout_id;

  if existing_count >= 25 then
    raise exception 'Office layouts support up to 25 custom objects' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_office_object_limit() from public, anon;

drop trigger if exists enforce_office_object_limit on public.office_objects;
create trigger enforce_office_object_limit
  before insert on public.office_objects
  for each row execute function public.enforce_office_object_limit();
