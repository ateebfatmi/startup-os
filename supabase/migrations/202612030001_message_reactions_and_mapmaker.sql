-- Support message emoji reaction updates for workspace members and align office_objects constraints with expanded map catalog.

drop policy if exists "Workspace members can update message reactions" on public.messages;
create policy "Workspace members can update message reactions"
  on public.messages for update
  to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = messages.workspace_id
      and wm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = messages.workspace_id
      and wm.user_id = auth.uid()
    )
  );

alter table public.office_objects drop constraint if exists office_objects_asset_key_supported;
alter table public.office_objects
  add constraint office_objects_asset_key_supported check (
    asset_key in (
      'planter','floor_lamp','lounge_bench','whiteboard','focus_pod',
      'standing_desk','conference_table','coffee_machine','bookshelf',
      'arcade_machine','custom_embed'
    )
  ) not valid;

alter table public.office_objects drop constraint if exists office_objects_transform_shape;
alter table public.office_objects
  add constraint office_objects_transform_shape check (
    jsonb_typeof(transform) = 'object'
    and (transform ?& array['x','y','z','rotationY','scale'])
    and (transform->>'x')::numeric between -20 and 20
    and (transform->>'y')::numeric between 0 and 6
    and (transform->>'z')::numeric between -16 and 16
    and (transform->>'scale')::numeric between 0.5 and 2
  ) not valid;
