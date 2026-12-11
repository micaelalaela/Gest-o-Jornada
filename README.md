# Gestão de Jornada

Painel de ponto, jornada e equipe. Funciona como site estático no GitHub Pages e
grava os dados no Supabase, com login, cargos e sincronização. Sem build: só
HTML, CSS e JavaScript.

![status](https://img.shields.io/badge/site-est%C3%A1tico-2ea44f) ![banco](https://img.shields.io/badge/banco-Supabase-3ecf8e)

## O que o app faz

- **Ponto por turnos**: vários turnos por dia (entrada/saída). O intervalo entre
  turnos vira pausa automática; pausas podem também ser marcadas manualmente
  (almoço, por exemplo).
- **Turno em andamento**: deixe só a entrada para registrar que ainda está
  trabalhando; o painel mostra o tempo decorrido ao vivo.
- **Batida rápida**: um clique grava o horário atual do dia no painel.
- **Calendário real**: marca trabalho, folga normal, folga abono, feriado/DSR,
  **férias** (por intervalo) e **substituição** (alguém cobre o dia de outro).
  Feriados brasileiros são calculados pela Páscoa (nacionais + 09/07 em São Paulo)
  e sinalizados no mês.
- **Resumo do mês**: horas trabalhadas, banco de horas, horas extras, pausas,
  dias com ponto, folgas, férias, substituições e feriados trabalhados de total.
- **Relatório por mês**: gráfico, histórico dos registros, foto do comprovante e
  descrição.
- **Equipe**: cards de colegas com resumo do mês e badge do dia (ponto, folga,
  férias ou substituição).
- **Membros e cargos**: o administrador vê as contas do projeto Supabase, troca
  o cargo (administrador, editor ou leitura) e reenvia o e-mail de confirmação.
- **Nuvem**: leitura ao abrir e envio a cada mudança. Sem internet, salva no
  aparelho e envia depois.
- **Backup** em JSON (com fotos) e planilha CSV do mês.
- **Log de eventos**: registro append-only no Supabase de criação de conta,
  login, criação/edição/remoção de pontos, batida rápida, equipe, calendário,
  férias/substituições, exportações, importação e interações na interface.
  Só o administrador abre a tela de log pelo botão **Log** no topo.

## Primeira tela e aprovação de conta

O app abre sempre na **tela de entrada**. O painel só é liberado depois que a
conta é aprovada e recebe um cargo. Não há modo local/editor sem banco: sem
`config.js`, a tela mostra “Banco não configurado”.

1. Na tela de entrada, clique em **Criar conta** e informe nome, e-mail e senha
   (mínimo 6 caracteres). Se o Supabase pedir confirmação, confirme o e-mail
   (o plano gratuito inclui essa opção).
2. A conta nasce em **aguardando aprovação** (`pending`). O app mostra a tela
   “Aguardando aprovação” e não carrega documentos, pontos ou fotos.
3. O administrador abre **O selo de nuvem → Membros e cargos** e escolhe o cargo
   da conta: **Administrador**, **Editor** ou **Leitura**. Ao trocar, a conta
   pendente libera em até ~20 s (ou em **Já foi aprovado? Atualizar**).
4. Editor/administrador criam, editam e removem; leitura apenas consulta.

A primeira conta do projeto nasce **administradora** para iniciar o fluxo
(bootstrap). Todas as outras nascem `pending`. Se já houver administrador, contas
antigas com cargo leitura também são migradas para `pending` pelo schema; o
admin aprova cada uma individualmente.

| Cargo | O que pode fazer |
| --- | --- |
| Administrador | Gerencia membros e cargos; edita tudo |
| Editor | Cria, edita e remove registros e marcações do calendário |
| Leitura | Consulta registros e relatórios; sem alterações |
| Aguardando aprovação | Não acessa documento, pontos nem fotos; só o próprio perfil |

### O que garante o bloqueio no banco

- O shell do painel fica oculto até o perfil ser aprovado; a primeira tela é
  sempre o formulário de entrada (se houver sessão salva, o e-mail vem
  preenchido e há o botão "Continuar como ..." para liberar sem redigitar a
  senha).
- As políticas RLS de `jornada_estado` e `jornada_fotos` exigem
  `auth.uid() = user_id and is_approved()`. Conta `pending` não lê nem grava
  documento ou foto, mesmo que a interface seja contornada.
- A conta pendente pode ler apenas o próprio perfil, para saber a situação.
- O admin altera cargos pela RPC `set_member_role`; não é possível remover o
  último administrador nem o próprio acesso de administrador.
- Sem sessão, as tabelas retornam `[]`; conta pendente retorna 0 linhas nos
  documentos e fotos.
- Sem `config.js`/secrets, o app não entra em modo local; mostra a tela de
  banco não configurado.

Em bases já criadas, aplique o `schema.sql` atualizado: ele inclui o papel
`pending`, a função `is_approved()`, as políticas RLS, a migração de leitores
antigos e o log de eventos (`audit_logs` + trigger de criação de conta).

## Log de eventos (Centro de log)

O botão **Log** aparece no topo do painel apenas para o administrador. Ao
abrir, mostra os eventos mais recentes (até 300), com data, e-mail, categoria,
ação e resumo. Tem busca por texto, atualização e exportação em CSV (com BOM,
para abrir corretamente no Excel/planilha). O log não bloqueia a ação: se o
envio para o banco falhar, a ação continua e o evento pode ficar ausente (o
console registra o aviso).

O que é gravado:

- `account_created` — criação de conta, pelo trigger no `auth.users` (mesmo
  quando o cadastro só pede confirmação de e-mail).
- `login` — login efetuado pela tela de entrada, pela tela da nuvem ou por
  cadastro; registra e-mail, rota e navegador.
- `point_created`, `point_updated`, `point_deleted` — pontos criados, editados
  e removidos (data, turnos, pausas e se tinha foto).
- `punch_added` — batida rápida (data/hora, usuário).
- `person_created`, `person_updated` — criação/edição de colegas.
- `calendar_changed`, `vacation_range`, `substitution_created` — alterações de
  calendário, férias e substituições.
- `export_json`, `export_csv`, `data_imported` — exportações de backup e
  importação de JSON.
- `ui_click`, `ui_change`, `ui_panel_open`, `ui_panel_close`,
  `ui_month_navigate`, `ui_calendar_mode` — interações na interface, com
  rótulo de botão/seleto e janela, com um limite por segundo para não poluir.

A tabela `public.audit_logs` guarda `id`, `user_id`, `user_email`, `action`,
`category`, `details` (JSON), `user_agent` e `created_at`. O cliente insere
somente eventos próprios (`auth.uid() = user_id`), somente leitura exclusiva do
administrador (`is_admin()`), e o `anon` não tem acesso. É append-only: o app
não edita nem apaga eventos pela interface. Os registros de `account_created`
vêm do trigger no banco, antes de existir sessão.

Para ver/limpar eventos fora do app, o admin pode usar o SQL Editor do
Supabase; o app não oferece exclusão, então o log tende a crescer. Se quiser
limitar, faça backup/CSV antes de qualquer limpeza. O log é rastreabilidade
operacional, não prova forense: uma sessão autenticada pode inserir registros
fictícios em nome dela; a proteção principal é RLS, admin-only e o fato de que
ações de dados são registradas também em vários pontos do app.

## Estrutura de arquivos

```
.
├─ index.html                      página única do app
├─ Banner-Spaten.png.webp          imagem do topo
├─ assets/
│  ├─ css/
│  │  ├─ styles.css                base visual (cards, relatório, calendário)
│  │  ├─ panel.css                 painel do dia, turnos, banco e ajustes
│  │  └─ auth.css                  tela de entrada / aprovação
│  └─ js/
│     ├─ config.js                 URL/chave do Supabase (vazia no repo; ver abaixo)
│     ├─ config.example.js         exemplo para preenchimento local
│     ├─ cloud.js                  login, sincronização, perfis e logEvent/listLogs (REST, sem SDK)
│     ├─ holidays.js               feriados brasileiros calculados
│     └─ app.js                    regras, calendário, telas, permissões e módulo de log
├─ supabase/
│  └─ schema.sql                   tabelas, RLS, is_approved, RPC de cargos e audit_logs
├─ .github/workflows/deploy.yml    Pages + gera config.js a partir de secrets
├─ README.md
├─ .nojekyll                       evita processamento do Jekyll no Pages
└─ .gitignore
```

## Rodar na sua máquina

Não precisa de instalação. Use um servidor estático:

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:4173`. Abrir o `index.html` por disco também funciona, mas
o servidor e mais fiel ao GitHub Pages.

## Ligar o Supabase (5 minutos)

1. Crie uma conta e um projeto em <https://supabase.com>.
2. Em **SQL Editor**, cole todo o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**. Isso cria
   `jornada_estado` (documento JSON), `jornada_fotos` (comprovantes),
   `profiles` (cargos, incluindo `pending`), a função `is_approved()`, as
   políticas RLS, as funções `ensure_my_profile` e `set_member_role`, a tabela
   `audit_logs`, a função/trigger `log_new_user_to_audit` e as políticas do
   log.
3. Em **Project Settings → API**, copie a **Project URL** e a chave
   **anon public / publishable**.
4. Configure o app de uma das formas:
   - **Recomendado (GitHub Pages via Actions):** guarde os segredos
     `SUPABASE_URL` e `SUPABASE_ANON_KEY` no repositório
     (Settings → Secrets and variables → Actions) e publique. O workflow
     `.github/workflows/deploy.yml` gera `assets/js/config.js` no build.
   - **Local ou deploy por branch:** preencha
     [`assets/js/config.js`](assets/js/config.js) com as duas informações. O
     arquivo fica vazio no repositório para não cometer chave.
5. Abra o app na primeira tela de entrada e escolha **Criar conta**. Informe
   seu nome (aparece no card do conferente), e-mail e senha (mínimo 6
   caracteres). Se o Supabase pedir confirmação, clique no link do e-mail (ou
   em **Reenviar e-mail de confirmação**). A conta nasce **aguardando
   aprovação**; o administrador define o cargo em **Membros e cargos**.

> A chave `anon` é pública de propósito: ela vai para o navegador. Quem protege
> os dados são as políticas RLS do `schema.sql`
> (`auth.uid() = user_id and is_approved()`). Nunca coloque a chave
> `service_role` no site.

### Como a sincronização evita perda de dados

- O documento inteiro e gravado em uma linha por usuario, com contador `rev`.
  A gravacao so passa se o `rev` do banco for o mêsmo que foi lido; se outro
  aparelho salvou antes, o app busca de novo e mescla.
- A mescla é por item: pessoas, dias de calendário e pontos. Vence o registro
  mais recente (`updatedAt`/`at`).
- Remocoes viram lapides por 120 dias, para um item apagado num aparelho não
  voltar do outro.
- As fotos não vao no documento JSON: ficam em IndexedDB no navegador e na
  tabela `jornada_fotos`, uma linha por (ponto, usuario). A chave composta
  impede que um usuario sobrescreva o comprovante de outro adivinhando o id.
  Antes de enviar, o app reduz a imagem para cerca de 100 KB.

## Publicar no GitHub Pages

**Opcao A — Actions (recomendada).** Com os secrets `SUPABASE_URL` e
`SUPABASE_ANON_KEY` definidos, o workflow `.github/workflows/deploy.yml` roda a
cada push em `main`, gera o `config.js` e publica no Pages. Nada de chave entra
no repositório.

**Opcao B — deploy por branch.** Em Settings → Pages, escolha **Deploy from a
branch**, `main` e `/ (root)`. Nesse caso o workflow não roda; preencha
`assets/js/config.js` localmente, commite e faça push. A chave anon continua
publica por design; o `service_role` nunca.

O `.nojekyll` esta no repositório, entao os arquivos sao servidos como estao.
Se mudar a URL ou a chave, atualize `config.js` (ou os secrets) e faça push.

## Uso diário

- **Painel**: dia de hoje, cronômetro do turno aberto, indicadores do mês e
  gráfico de horas por dia.
- **Batida rápida**: **Bater entrada/saida agora** no painel.
- **Relatório**: clique no seu card. Altere o mês nas setas do calendário.
  - Modos: Trabalhado, Folga, Folga abono, Feriado/DSR, **Férias**,
    **Substituição** e Limpar. Clique no dia para aplicar/toggle.
  - Em **Férias e substituições** (dentro do calendário) você pode marcar um
    intervalo inteiro de férias e, para um coferente, escolher quem substitui
    e em que data. A substituição marca o dia como trabalho para quem cobre e
    remove esse efeito quando a substituição é limpa.
  - Para registrar horarios, use **Novo ponto**: adicione turnos, use **Entrada
    agora**/**Saida agora** ou **Repetir ultimo dia**. Pausas e comprovante ficam
    em itens expansíveis para manter o formulário curto.
  - **CSV** baixa a planilha do mês exibido.
- **Backup**: selo de nuvem → **Exportar JSON** / **Importar JSON**. A importação
  mescla com os dados atuais, sem apagar.

## Regras de cálculo

- Jornada de referência: **8h por dia com ponto**.
- Cada turno conta do início ao fim. Turno que termina antes de comecar atravessa
  a meia-noite.
- Pausas = soma dos intervalos entre turnos + pausas manualmente marcadas.
- Saldo do mês = horas trabalhadas − 8h por dia com ponto − 8h por folga normal.
- Folga abono, feriado/DSR, **ferias** e **substituição** não debitam horas.
- Feriado/DSR pode ser marcado junto com dia trabalhado (feriado trabalhado).
- Feriados automáticos sao apenas sinalização: não alteram o saldo até você
  marcar o dia como feriado/DSR.

## Dados e privacidade

- Sem `config.js`/secrets, o app fica na tela de banco não configurado; não há
  editor local nem dados visíveis.
- Com conta aprovada, o documento e as fotos ficam no seu projeto Supabase,
  protegidos por RLS (`auth.uid() = user_id and is_approved()`). A tabela de
  perfis permite ao admin ler as contas e trocar cargos; o cliente nunca grava
  direto em `profiles`.
- Uma conta pendente só lê o próprio perfil, para exibir a tela de aprovação.
  O documento e as fotos ficam bloqueados no banco, não apenas na interface.
- O log de eventos fica em `audit_logs`: o cliente insere só eventos próprios,
  só o admin lê e o `anon` não acessa. A criação de conta é registrada por
  trigger no `auth.users`. O log não guarda senhas, tokens ou conteúdo de
  foto; guarda e-mail, ação, categoria, detalhes curtos e navegador. O botão
  **Log** só aparece para o administrador.
- A sessão fica no navegador e é renovada automaticamente. **Sair da conta** não
  apaga os dados locais.
- Limite por foto: o app reduz a imagem para caber em cerca de 100 KB.
- **Limitação atual:** cada login mantém seu próprio documento JSON. O painel
  Membros gerencia as contas e cargos; para compartilhar a mesma base entre
  várias contas, o próximo passo é uma tabela de equipe compartilhada.

## Problemas comuns

| Sintoma | Causa provavel | O que fazer |
| --- | --- | --- |
| Tela "Banco não configurado" | `config.js` vazio/secrets ausentes | Preencha URL e chave anon ou configure os secrets |
| Primeira tela não é login | Build antigo sem o gate | Atualize o site e faça hard reload |
| "Sessao expirou" | Token vencido | Entre novamente pela tela de entrada |
| Conta criada, mas não entra | Confirmação de e-mail | Confirme o e-mail ou use Reenviar; depois aguarde aprovação |
| Tela "Aguardando aprovação" | Admin não definiu o cargo | Admin: Membros e cargos → escolha Administrador, Editor ou Leitura |
| Cargo continua "Leitura" | O admin não trocou o cargo | Selo de nuvem → Membros e cargos → Editor |
| Dados visíveis com conta pendente | RLS/schema antigo sem `is_approved` | Rode o schema atual e confira as políticas |
| Membros não carregam | Conta não é admin ou RLS | Confirme o cargo administrador e rode o schema atual |
| Foto não aparece | Store bloqueado ou foto muito grande | Permita storage para o site; tente uma foto menor |
| Log não carrega ou lista vazia | Não é admin, schema sem `audit_logs`/RLS, ou banco fora | Confira o cargo administrador, rode o schema atual e verifique a internet; o botão fica oculto para os outros cargos |
| Log vazio | Nenhuma ação registrada ou filtro ativo | Abra o log sem filtro e clique em **Atualizar**; eventos recentes do seu login devem aparecer |
| Pagina sem estilo no Pages | Caminho errado | Mantenha `assets/` na raiz e use `.nojekyll` |

## Licenca

Uso pessoal e livre. Sem garantias.