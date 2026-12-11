-- Harden messaging, channel privacy, and direct-message isolation under RLS.

create index if not exists idx_channel_members_user
  on public.channel_members(user_id, channel_id);

create or replace function public.can_access_channel(target_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.channels c
    where c.id = target_channel
      and public.is_workspace_member(c.workspace_id)
      and (
        not c.is_private
        or c.created_by = (select auth.uid())
        or public.has_workspace_role(c.workspace_id, array['owner','admin']::public.workspace_role[])
        or exists (
          select 1
          from public.channel_members cm
          where cm.channel_id = c.id
            and cm.user_id = (select auth.uid())
        )
      )
  );
$$;

revoke execute on function public.can_access_channel(uuid) from public, anon;
grant execute on function public.can_access_channel(uuid) to authenticated;

drop policy if exists "Channel members can view membership" on public.channel_members;
create policy "Channel members can view membership"
  on public.channel_members for select
  to authenticated
  using (public.can_access_channel(channel_id));

drop policy if exists "Channel managers can add members" on public.channel_members;
create policy "Channel managers can add members"
  on public.channel_members for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.channels c
      join public.workspace_members wm
        on wm.workspace_id = c.workspace_id
       and wm.user_id = channel_members.user_id
      where c.id = channel_members.channel_id
        and (
          c.created_by = (select auth.uid())
          or public.has_workspace_role(c.workspace_id, array['owner','admin']::public.workspace_role[])
        )
    )
  );

drop policy if exists "Channel managers or members can leave" on public.channel_members;
create policy "Channel managers or members can leave"
  on public.channel_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.channels c
      where c.id = channel_members.channel_id
        and (
          c.created_by = (select auth.uid())
          or public.has_workspace_role(c.workspace_id, array['owner','admin']::public.workspace_role[])
        )
    )
  );

drop policy if exists "Workspace members can view channels" on public.channels;
create policy "Workspace members can view channels"
  on public.channels for select
  to authenticated
  using (public.can_access_channel(id));

drop policy if exists "Workspace members can create channels" on public.channels;
create policy "Workspace members can create channels"
  on public.channels for insert
  to authenticated
  with check (
    public.is_workspace_member(workspace_id)
    and (created_by is null or created_by = (select auth.uid()))
  );

drop policy if exists "Workspace members can view messages" on public.messages;
create policy "Workspace members can view messages"
  on public.messages for select
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (
      (
        channel_id is not null
        and recipient_id is null
        and exists (
          select 1
          from public.channels c
          where c.id = messages.channel_id
            and c.workspace_id = messages.workspace_id
            and public.can_access_channel(c.id)
        )
      )
      or (
        channel_id is null
        and recipient_id is not null
        and ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)
      )
    )
  );

drop policy if exists "Workspace members can post messages" on public.messages;
create policy "Workspace members can post messages"
  on public.messages for insert
  to authenticated
  with check (
    public.is_workspace_member(workspace_id)
    and sender_id = (select auth.uid())
    and (
      (
        channel_id is not null
        and recipient_id is null
        and exists (
          select 1
          from public.channels c
          where c.id = messages.channel_id
            and c.workspace_id = messages.workspace_id
            and public.can_access_channel(c.id)
        )
      )
      or (
        channel_id is null
        and recipient_id is not null
        and exists (
          select 1
          from public.workspace_members wm
          where wm.workspace_id = messages.workspace_id
            and wm.user_id = messages.recipient_id
        )
      )
    )
  );

drop policy if exists "Workspace members can update message reactions" on public.messages;
create policy "Workspace members can update message reactions"
  on public.messages for update
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (
      (
        channel_id is not null
        and recipient_id is null
        and exists (
          select 1
          from public.channels c
          where c.id = messages.channel_id
            and c.workspace_id = messages.workspace_id
            and public.can_access_channel(c.id)
        )
      )
      or (
        channel_id is null
        and recipient_id is not null
        and ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)
      )
    )
  )
  with check (
    public.is_workspace_member(workspace_id)
    and (
      (
        channel_id is not null
        and recipient_id is null
        and exists (
          select 1
          from public.channels c
          where c.id = messages.channel_id
            and c.workspace_id = messages.workspace_id
            and public.can_access_channel(c.id)
        )
      )
      or (
        channel_id is null
        and recipient_id is not null
        and ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)
      )
    )
  );

create or replace function public.guard_message_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
    or new.workspace_id is distinct from old.workspace_id
    or new.channel_id is distinct from old.channel_id
    or new.sender_id is distinct from old.sender_id
    or new.recipient_id is distinct from old.recipient_id
    or new.created_at is distinct from old.created_at then
    raise exception 'Immutable message routing fields cannot be modified' using errcode = '42501';
  end if;

  if (new.content is distinct from old.content or new.attachments is distinct from old.attachments)
    and (select auth.uid()) is distinct from old.sender_id then
    raise exception 'Only the message author can edit message content' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_message_mutation on public.messages;
create trigger guard_message_mutation
  before update on public.messages
  for each row execute function public.guard_message_mutation();
