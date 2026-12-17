-- WhatsChat schema: شغّله كاملاً في Supabase → SQL Editor

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (char_length(username) between 1 and 40),
  avatar_url text, about text default '', last_seen timestamptz default now()
);
create table conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false, name text,
  created_by uuid references profiles(id), created_at timestamptz default now()
);
create table members (
  conversation_id uuid references conversations on delete cascade,
  user_id uuid references profiles on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  last_read timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations on delete cascade,
  sender_id uuid not null references profiles,
  kind text not null default 'text' check (kind in ('text','image','video','file','sticker')),
  body text check (char_length(body) <= 4000), media_url text,
  reply_to uuid references messages on delete set null,
  mentions uuid[] not null default '{}', created_at timestamptz not null default now()
);
create index on messages (conversation_id, created_at desc);

create function is_member(cid uuid) returns boolean language sql security definer stable set search_path = public as
$$ select exists (select 1 from members where conversation_id = cid and user_id = auth.uid()) $$;
create function is_admin(cid uuid) returns boolean language sql security definer stable set search_path = public as
$$ select exists (select 1 from members where conversation_id = cid and user_id = auth.uid() and role = 'admin') $$;

-- إنشاء محادثة فردية (أو إرجاع الموجودة) أو مجموعة
create function create_chat(uids uuid[], gname text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; u uuid;
begin
  uids := array(select distinct x from unnest(uids) x where x <> auth.uid());
  if coalesce(array_length(uids, 1), 0) = 0 or array_length(uids, 1) > 256 then raise exception 'invalid members'; end if;
  if gname is null then
    select m1.conversation_id into cid from members m1
      join members m2 on m2.conversation_id = m1.conversation_id
      join conversations c on c.id = m1.conversation_id
     where not c.is_group and m1.user_id = auth.uid() and m2.user_id = uids[1] limit 1;
    if cid is not null then return cid; end if;
  end if;
  insert into conversations (is_group, name, created_by) values (gname is not null, left(gname, 60), auth.uid()) returning id into cid;
  insert into members (conversation_id, user_id, role) values (cid, auth.uid(), 'admin');
  foreach u in array uids loop insert into members (conversation_id, user_id) values (cid, u) on conflict do nothing; end loop;
  return cid;
end $$;

-- إنشاء الملف الشخصي تلقائياً عند التسجيل
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username) values (new.id, left(coalesce(nullif(new.raw_user_meta_data->>'username', ''), split_part(new.email, '@', 1)), 40));
  return new;
end $$;
create trigger on_auth_user after insert on auth.users for each row execute function handle_new_user();

-- بيانات تجريبية: مجموعة عامة ينضم لها كل مستخدم جديد
insert into conversations (id, is_group, name) values ('00000000-0000-0000-0000-000000000001', true, 'WhatsChat 👋');
create function join_general() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into members (conversation_id, user_id) values ('00000000-0000-0000-0000-000000000001', new.id) on conflict do nothing;
  return new;
end $$;
create trigger t_join after insert on profiles for each row execute function join_general();

-- الأمان (RLS): لا أحد يقرأ محادثة ليس عضواً فيها
alter table profiles enable row level security;
alter table conversations enable row level security;
alter table members enable row level security;
alter table messages enable row level security;
create policy p_sel on profiles for select to authenticated using (true);
create policy p_upd on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy c_sel on conversations for select to authenticated using (is_member(id));
create policy m_sel on members for select to authenticated using (is_member(conversation_id));
create policy m_upd on members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy m_ins on members for insert to authenticated with check (is_admin(conversation_id));
create policy m_del on members for delete to authenticated using (user_id = auth.uid() or is_admin(conversation_id));
create policy g_sel on messages for select to authenticated using (is_member(conversation_id));
create policy g_ins on messages for insert to authenticated with check (sender_id = auth.uid() and is_member(conversation_id));
create policy g_del on messages for delete to authenticated using (sender_id = auth.uid());
revoke update on members from authenticated;
grant update (last_read) on members to authenticated;  -- لمنع المستخدم من ترقية نفسه إلى مشرف

-- التخزين
insert into storage.buckets (id, name, public, file_size_limit) values ('media', 'media', true, 26214400) on conflict do nothing;
create policy media_ins on storage.objects for insert to authenticated with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_sel on storage.objects for select using (bucket_id = 'media');
create policy media_del on storage.objects for delete to authenticated using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime
alter publication supabase_realtime add table messages, members;
