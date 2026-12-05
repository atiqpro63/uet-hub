create or replace function private.guard_department_profile_role_changes()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.role is distinct from old.role and not private.is_owner() then
    if old.role in ('admin','owner') or new.role = 'owner' then
      raise exception 'Only the owner can change existing administrator or owner roles';
    end if;
    if new.role = 'admin' and old.account_status <> 'pending' then
      raise exception 'Admins can only appoint a newly invited pending account';
    end if;
  end if;
  if old.role in ('admin','owner')
     and new.account_status is distinct from old.account_status
     and not private.is_owner() then
    raise exception 'Only the owner can change existing administrator access';
  end if;
  if old.role = 'owner' and new.role is distinct from 'owner' then
    raise exception 'The owner account cannot be demoted through this operation';
  end if;
  return new;
end
$$;