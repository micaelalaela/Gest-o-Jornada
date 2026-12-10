/* =========================================================
   Gestão de Jornada — configuração da nuvem
   ---------------------------------------------------------
   1. Crie um projeto gratuito em https://supabase.com
   2. Rode o SQL de supabase/schema.sql no SQL Editor
   3. Copie "Project URL" e "anon public key" em
      Project Settings → API e cole abaixo
   4. Publique o site (GitHub Pages). Pronto: os dados passam
      a ser salvos no banco e sincronizados ao abrir o app.

   A chave "anon" é pública de propósito. A proteção real vem
   das políticas de RLS criadas por supabase/schema.sql, que só
   deixam cada usuário ler e gravar as próprias linhas.
   ========================================================= */

window.JORNADA_CONFIG = {
  supabaseUrl: 'https://xayovzaqbebvaebjclxg.supabase.co/rest/v1/',
  supabaseAnonKey: 'sb_publishable_vr46kCI1p8l1vBgZGxpqsg_iyXJiqP6',
  table: 'jornada_estado',
  photosTable: 'jornada_fotos',
};
