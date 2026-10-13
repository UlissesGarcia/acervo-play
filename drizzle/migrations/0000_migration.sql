create type public.app_role as enum ('admin','user');
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null, role app_role not null, unique(user_id,role));
grant select on public.user_roles to authenticated; grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create or replace function public.has_role(_user_id uuid,_role app_role) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
create policy "own roles" on public.user_roles for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, name text,
  owner_id uuid references public.profiles(id) on delete cascade,
  plan text not null default 'mensal',
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated; grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "view own or admin" on public.profiles for select to authenticated using (id=auth.uid() or owner_id=auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "admin manage" on public.profiles for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create or replace function public.has_access(_uid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select public.has_role(_uid,'admin') or exists(
    select 1 from public.profiles p join public.profiles o on o.id = coalesce(p.owner_id,p.id)
    where p.id=_uid and p.active and o.active and o.expires_at > now())
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,email,name,owner_id,plan,expires_at)
  values (new.id,new.email,coalesce(new.raw_user_meta_data->>'name',new.email),
    nullif(new.raw_user_meta_data->>'owner_id','')::uuid,
    coalesce(new.raw_user_meta_data->>'plan','mensal'),
    nullif(new.raw_user_meta_data->>'expires_at','')::timestamptz);
  if not exists(select 1 from public.user_roles where role='admin') then
    insert into public.user_roles(user_id,role) values (new.id,'admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.categories (id uuid primary key default gen_random_uuid(), name text not null unique, created_at timestamptz not null default now());
create table public.books (id uuid primary key default gen_random_uuid(), title text not null, author text, description text, category_id uuid references public.categories(id) on delete set null, file_path text not null, created_at timestamptz not null default now());
grant select, insert, update, delete on public.categories, public.books to authenticated; grant all on public.categories, public.books to service_role;
alter table public.categories enable row level security; alter table public.books enable row level security;
create policy "read cats" on public.categories for select to authenticated using (public.has_access(auth.uid()));
create policy "admin cats" on public.categories for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "read books" on public.books for select to authenticated using (public.has_access(auth.uid()));
create policy "admin books" on public.books for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create policy "read book files" on storage.objects for select to authenticated using (bucket_id='books' and public.has_access(auth.uid()));
create policy "admin upload books" on storage.objects for insert to authenticated with check (bucket_id='books' and public.has_role(auth.uid(),'admin'));
create policy "admin delete books" on storage.objects for delete to authenticated using (bucket_id='books' and public.has_role(auth.uid(),'admin'));

insert into public.categories(name) values ('Romance'),('Ficção'),('Autoajuda'),('Negócios'),('Infantil');