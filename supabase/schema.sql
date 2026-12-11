-- =========================================================
-- Gestão de Jornada — banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase.
-- Pode rodar de novo: nada é apagado.
-- =========================================================

-- 1. Documento JSON com todo o painel (você, equipe, calendário, pontos)
create table if not exists public.jornada_estado (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  payload    jsonb not null default '{}'::jsonb,
  rev        bigint not null default 1,
  updated_at timestamptz not null default now()
);

comment on table public.jornada_estado is
  'Um documento JSON por usuário com todo o estado do painel Gestão de Jornada.';

-- 2. Perfis e cargos de acesso
--    admin  = gerencia membros e cargos
--    editor = cria/edita registros
--    viewer = apenas visualiza
create table if not exists public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  email               text,
  role                text not null default 'viewer'
                     check (role in ('admin', 'editor', 'viewer', 'pending')),
  display_name        text,
  email_confirmed_at  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Compatibilidade: já roda sem erro em bases criadas com o schema anterior.
alter table public.profiles add column if not exists display_name text;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'editor', 'viewer', 'pending'));

comment on table public.profiles is
  'Cargo de acesso da conta: admin gestão membros; editor escreve; viewer lê; pending aguarda aprovação.';

alter table public.profiles enable row level security;

-- 3. Fotos dos comprovantes, uma linha por (ponto, usuário).
--    A chave composta evita que um usuário sobrescreva o comprovante
--    de outro apenas adivinhando o id do ponto.
create table if not exists public.jornada_fotos (
  id         text not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       text not null,
  updated_at timestamptz not null default now(),
  primary key (id, user_id)
);

comment on table public.jornada_fotos is
  'Comprovantes em base64 ligados ao id do registro de ponto.';

-- Migração: troca a chave antiga (só id) pela composta (id, user_id).
do $$
declare
  pk_name name;
begin
  select c.conname into pk_name
    from pg_constraint c
   where c.conrelid = 'public.jornada_fotos'::regclass
     and c.contype = 'p'
   limit 1;

  if pk_name is not null then
    execute format('alter table public.jornada_fotos drop constraint %I', pk_name);
  end if;

  alter table public.jornada_fotos add primary key (id, user_id);
end $$;

create index if not exists jornada_fotos_user_idx
  on public.jornada_fotos (user_id);

comment on table public.jornada_fotos is
  'Comprovantes em base64 ligados ao id do registro de ponto.';

-- 4. Helpers de segurança
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Acesso ao conteúdo só com cargo definido: admin, editor ou viewer.
-- Contas pendentes leem apenas o próprio perfil (para saber a situação),
-- mas não acessam documento ou fotos.
create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role in ('admin', 'editor', 'viewer')
  );
$$;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;

-- Cria o perfil novo automaticamente.
-- A primeira conta do projeto vira admin (bootstrap); as seguintes nascem
-- pending e só entram no app após o admin definir o cargo.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role, display_name, email_confirmed_at)
  values (
    new.id,
    new.email,
    case when exists (select 1 from public.profiles) then 'pending' else 'admin' end,
    nullif(new.raw_user_meta_data->>'full_name', ''),
    new.email_confirmed_at
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(excluded.display_name, public.profiles.display_name),
        email_confirmed_at = excluded.email_confirmed_at,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill para perfis criados antes dessa coluna existir.
update public.profiles p
   set email_confirmed_at = u.email_confirmed_at
  from auth.users u
 where u.id = p.id
   and p.email_confirmed_at is null;

-- Backfill do nome cadastrado no signup (quando existir).
update public.profiles p
   set display_name = coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), p.display_name)
  from auth.users u
 where u.id = p.id
   and p.display_name is null;

-- Leitores antigos viram pending se houver admin; o admin aprova individualmente.
update public.profiles p
   set role = 'pending',
       updated_at = now()
 where p.role = 'viewer'
   and exists (select 1 from public.profiles a where a.role = 'admin');

-- Se o gatilho não rodou (projeto antigo), garante o perfil da sessão.
create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if found then
    return v_profile;
  end if;

  insert into public.profiles (id, email, role, display_name, email_confirmed_at)
  values (
    auth.uid(),
    (select email from auth.users where id = auth.uid()),
    case when exists (select 1 from public.profiles) then 'pending' else 'admin' end,
    nullif((select raw_user_meta_data->>'full_name' from auth.users where id = auth.uid()), ''),
    (select email_confirmed_at from auth.users where id = auth.uid())
  )
  on conflict (id) do nothing;

  select * into v_profile from public.profiles where id = auth.uid();
  return v_profile;
end;
$$;

revoke all on function public.ensure_my_profile() from public;
grant execute on function public.ensure_my_profile() to authenticated;

-- Só admin troca cargo. Não permite tirar o próprio cargo de admin.
create or replace function public.set_member_role(target uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admins integer;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;

  if new_role not in ('admin', 'editor', 'viewer', 'pending') then
    raise exception 'Cargo inválido';
  end if;

  if target = auth.uid() and new_role <> 'admin' then
    raise exception 'Você não pode remover seu próprio acesso de administrador';
  end if;

  if new_role <> 'admin' then
    select count(*) into v_admins
      from public.profiles
     where role = 'admin'
       and id <> target;
    if v_admins <= 0 then
      raise exception 'Não é possível remover o último administrador do projeto';
    end if;
  end if;

  update public.profiles
     set role = new_role,
         updated_at = now()
   where id = target;

  if not found then
    raise exception 'Membro não encontrado';
  end if;
end;
$$;

revoke all on function public.set_member_role(uuid, text) from public;
grant execute on function public.set_member_role(uuid, text) to authenticated;

-- 5. Segurança: cada usuário só enxerga e altera as próprias linhas.
alter table public.jornada_estado enable row level security;
alter table public.jornada_fotos  enable row level security;

drop policy if exists "jornada_estado_select" on public.jornada_estado;
drop policy if exists "jornada_estado_insert" on public.jornada_estado;
drop policy if exists "jornada_estado_update" on public.jornada_estado;
drop policy if exists "jornada_estado_delete" on public.jornada_estado;
drop policy if exists "jornada_fotos_select"  on public.jornada_fotos;
drop policy if exists "jornada_fotos_insert"  on public.jornada_fotos;
drop policy if exists "jornada_fotos_update"  on public.jornada_fotos;
drop policy if exists "jornada_fotos_delete"  on public.jornada_fotos;

create policy "jornada_estado_select" on public.jornada_estado
  for select to authenticated
  using (auth.uid() = user_id and public.is_approved());

create policy "jornada_estado_insert" on public.jornada_estado
  for insert to authenticated
  with check (auth.uid() = user_id and public.is_approved());

create policy "jornada_estado_update" on public.jornada_estado
  for update to authenticated
  using (auth.uid() = user_id and public.is_approved())
  with check (auth.uid() = user_id and public.is_approved());

create policy "jornada_estado_delete" on public.jornada_estado
  for delete to authenticated
  using (auth.uid() = user_id and public.is_approved());

create policy "jornada_fotos_select" on public.jornada_fotos
  for select to authenticated
  using (auth.uid() = user_id and public.is_approved());

create policy "jornada_fotos_insert" on public.jornada_fotos
  for insert to authenticated
  with check (auth.uid() = user_id and public.is_approved());

create policy "jornada_fotos_update" on public.jornada_fotos
  for update to authenticated
  using (auth.uid() = user_id and public.is_approved())
  with check (auth.uid() = user_id and public.is_approved());

create policy "jornada_fotos_delete" on public.jornada_fotos
  for delete to authenticated
  using (auth.uid() = user_id and public.is_approved());

drop policy if exists "profiles_select" on public.profiles;

create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- Não há políticas de insert/update/delete em profiles para o cliente:
-- criação pelo gatilho e troca de cargo por set_member_role(),
-- ambos security definer com checagem de admin.

-- 6. Log de eventos (auditoria)
--    Registro append-only de cadastros, logins, edições e interações.
--    O cliente insere apenas eventos próprios; a leitura é exclusiva do admin.
create table if not exists public.audit_logs (
  id           bigint generated always as identity primary key,
  user_id      uuid references auth.users (id) on delete set null,
  user_email   text,
  action       text not null,
  category     text not null default 'app',
  details      jsonb not null default '{}'::jsonb,
  user_agent   text,
  created_at   timestamptz not null default now()
);

comment on table public.audit_logs is
  'Log append-only de eventos do app: cadastros, logins, edições e interações.';

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create index if not exists audit_logs_user_action_idx
  on public.audit_logs (user_id, action);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_select_admin" on public.audit_logs;
drop policy if exists "audit_logs_insert_own" on public.audit_logs;

create policy "audit_logs_select_admin" on public.audit_logs
  for select to authenticated
  using (public.is_admin());

create policy "audit_logs_insert_own" on public.audit_logs
  for insert to authenticated
  with check (auth.uid() = user_id);

revoke all on public.audit_logs from anon;
grant select, insert on public.audit_logs to authenticated;

-- Criação de conta: registra direto no banco, antes de qualquer sessão.
create or replace function public.log_new_user_to_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (user_id, user_email, action, category, details)
  values (
    new.id,
    new.email,
    'account_created',
    'auth',
    jsonb_build_object('email_confirmed_at', new.email_confirmed_at)
  );
  return new;
end;
$$;

revoke all on function public.log_new_user_to_audit() from public;

drop trigger if exists on_auth_user_created_audit on auth.users;
create trigger on_auth_user_created_audit
  after insert on auth.users
  for each row execute function public.log_new_user_to_audit();
