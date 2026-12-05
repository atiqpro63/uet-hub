create or replace function private.guard_department_profile_role_changes()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.role is distinct from old.role and not private.is_owner() then
    if old.role in ('admin','owner') or new.role in ('admin','owner') then
      raise exception 'Only the owner can appoint or remove administrators';
    end if;
  end if;
  if old.role in ('admin','owner')
     and new.account_status is distinct from old.account_status
     and not private.is_owner() then
    raise exception 'Only the owner can change administrator access';
  end if;
  if old.role = 'owner' and new.role is distinct from 'owner' then
    raise exception 'The owner account cannot be demoted through this operation';
  end if;
  return new;
end
$$;

drop policy if exists department_roster_manager_read on public.department_roster;
create policy department_roster_manager_read on public.department_roster
for select to authenticated using (private.is_admin_or_owner());

drop policy if exists department_roster_manager_manage on public.department_roster;
create policy department_roster_manager_manage on public.department_roster
for all to authenticated
using (private.is_admin_or_owner())
with check (private.is_admin_or_owner());