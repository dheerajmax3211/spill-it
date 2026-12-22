-- Fixes from the reviews of 2026-12-22.

-- S1: a login attached after an answer was saved must not see it before the reveal. Logins that
-- already exist count as having always been there.
alter table identities add column created_at timestamptz not null default 'epoch';
alter table identities alter column created_at set default now();

-- S8: one upload is converted by one request at a time.
alter table media add column converting_at timestamptz;

-- S5: a signed upload URL stays valid for hours. Refuse its file once the upload is finished,
-- failed or deleted. Supabase allows triggers on storage.objects, with the function outside storage.
create function public.refuse_unwanted_audio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bucket_id = 'audio' and new.name like 'raw/%' and not exists (
    select 1 from public.media m
    where 'raw/' || m.id::text = new.name and m.status = 'uploading' and m.deleted_at is null
  ) then
    raise exception 'That upload is no longer wanted.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.refuse_unwanted_audio() from anon, authenticated, public;

create trigger refuse_unwanted_audio before insert or update on storage.objects
for each row execute function public.refuse_unwanted_audio();
