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

-- 2. Fotos dos comprovantes de ponto, uma linha por foto.
--    Ficam separadas para o documento principal continuar pequeno.
create table if not exists public.jornada_fotos (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       text not null,
  updated_at timestamptz not null default now()
);

create index if not exists jornada_fotos_user_idx
  on public.jornada_fotos (user_id);

comment on table public.jornada_fotos is
  'Comprovantes em base64 ligados ao id do registro de ponto.';

-- 3. Segurança: cada usuário só enxerga as próprias linhas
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
  for select to authenticated using (auth.uid() = user_id);

create policy "jornada_estado_insert" on public.jornada_estado
  for insert to authenticated with check (auth.uid() = user_id);

create policy "jornada_estado_update" on public.jornada_estado
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "jornada_estado_delete" on public.jornada_estado
  for delete to authenticated using (auth.uid() = user_id);

create policy "jornada_fotos_select" on public.jornada_fotos
  for select to authenticated using (auth.uid() = user_id);

create policy "jornada_fotos_insert" on public.jornada_fotos
  for insert to authenticated with check (auth.uid() = user_id);

create policy "jornada_fotos_update" on public.jornada_fotos
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "jornada_fotos_delete" on public.jornada_fotos
  for delete to authenticated using (auth.uid() = user_id);
