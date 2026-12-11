/* ============================================================
   Gestão de Jornada — exemplo de configuração
   ------------------------------------------------------------
   Copie para `assets/js/config.js` e preencha com o Project URL
   e a chave "anon public" do seu projeto Supabase:

     cp assets/js/config.example.js assets/js/config.js

   1. Crie o projeto em https://supabase.com
   2. Rode supabase/schema.sql no SQL Editor
   3. Project Settings → API: copie "Project URL" e a chave
      "anon public" / "publishable"
   4. Para publicar, use os secrets do GitHub (SUPABASE_URL e
      SUPABASE_ANON_KEY); o workflow de Pages gera o config.js.

   A chave anon é pública por design. RLS protege os dados.
   ============================================================ */

window.JORNADA_CONFIG = {
  supabaseUrl: 'https://SEU-PROJETO.supabase.co',
  supabaseAnonKey: 'SUA_CHAVE_ANON_PUBLICA',
  table: 'jornada_estado',
  photosTable: 'jornada_fotos',
};