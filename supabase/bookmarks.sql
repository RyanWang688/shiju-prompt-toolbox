-- One-time migration. Likes and anonymous sessions remain independent.
begin;
create table public.shiju_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null check (item ~ '^(card|news):[^[:cntrl:]]{1,160}$'),
  primary key (user_id,item)
);
alter table public.shiju_bookmarks enable row level security;
revoke all on public.shiju_bookmarks from public, anon, authenticated;
grant select, insert, delete on public.shiju_bookmarks to authenticated;
create policy own_bookmarks on public.shiju_bookmarks for all to authenticated
using (user_id=(select auth.uid()) and (select auth.jwt()->>'is_anonymous')='false' and coalesce((select auth.jwt()->>'email'),'')<>'');
create function public.sync_shiju_bookmarks(owner_id uuid, additions text[], removals text[])
returns text[] language plpgsql security invoker set search_path='' as $$
begin
  if owner_id is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false' or coalesce(auth.jwt()->>'email','')='' then
    raise insufficient_privilege;
  end if;
  if cardinality(additions)+cardinality(removals)>0 then
    delete from public.shiju_bookmarks where user_id=owner_id and item=any(removals);
    insert into public.shiju_bookmarks(user_id,item) select owner_id,unnest(additions) on conflict do nothing;
  end if;
  return array(select item from public.shiju_bookmarks where user_id=owner_id order by item);
end $$;
revoke execute on function public.sync_shiju_bookmarks(uuid,text[],text[]) from public, anon;
grant execute on function public.sync_shiju_bookmarks(uuid,text[],text[]) to authenticated;
commit;
