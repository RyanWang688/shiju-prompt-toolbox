begin;
create table public.shiju_news_reads (
 user_id uuid not null references auth.users(id) on delete cascade,
 news_id text not null check (length(news_id)<=200),
 primary key(user_id,news_id)
);
alter table public.shiju_news_reads enable row level security;
revoke all on public.shiju_news_reads from public,anon,authenticated;
grant select,insert on public.shiju_news_reads to authenticated;
create policy own_reads on public.shiju_news_reads for all to authenticated
using (user_id=(select auth.uid()) and (select auth.jwt()->>'is_anonymous')='false' and coalesce((select auth.jwt()->>'email'),'')<>'');
create function public.sync_shiju_news_reads(owner_id uuid, initial_ids text[], additions text[])
returns text[] language plpgsql security invoker set search_path='' as $$
begin
 if owner_id is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false' or coalesce(auth.jwt()->>'email','')='' then
  raise insufficient_privilege;
 end if;
 -- The empty ID claims initialization exactly once across devices.
 insert into public.shiju_news_reads values(owner_id,'') on conflict do nothing;
 if found then additions:=initial_ids || additions; end if;
 insert into public.shiju_news_reads select owner_id,unnest(additions) on conflict do nothing;
 return array(select news_id from public.shiju_news_reads where user_id=owner_id and news_id<>'' order by news_id);
end $$;
revoke execute on function public.sync_shiju_news_reads(uuid,text[],text[]) from public,anon;
grant execute on function public.sync_shiju_news_reads(uuid,text[],text[]) to authenticated;
commit;
