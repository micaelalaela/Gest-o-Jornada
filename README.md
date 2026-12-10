# Gestão de Jornada

Painel pessoal de jornada e controle de ponto. Funciona no navegador, salva no
banco de dados e sincroniza ao abrir o app. É um site estático: roda no GitHub
Pages, sem servidor e sem build.

![status](https://img.shields.io/badge/site-est%C3%A1tico-2ea44f) ![banco](https://img.shields.io/badge/banco-Supabase-3ecf8e)

## O que o app faz

- **Ponto por turnos**: cada dia aceita vários turnos (início e fim). O intervalo
  entre turnos vira pausa automática, descontada das horas.
- **Turno em andamento**: deixe só a entrada para registrar que você ainda está
  trabalhando. O painel mostra o tempo decorrido ao vivo.
- **Batida rápida**: um clique no painel grava o horário atual do dia.
- **Calendário** com dia trabalhado, folga normal (debita 8h), folga abono
  (autorizada, não debita) e feriado/DSR (não debita).
- **Resumo do mês**: horas trabalhadas, banco de horas, horas extras, pausas,
  dias trabalhados, folgas e feriados trabalhados de total.
- **Relatório completo** por mês, com gráfico de horas por dia e histórico dos
  registros, foto do comprovante e descrição.
- **Banco de dados na nuvem** (Supabase): leitura ao abrir e envio a cada
  mudança. Sem internet, continua salvando no aparelho e envia depois.
- **Backup** em JSON (com fotos) e planilha CSV do mês.
- **Equipe**: cards de colegas com calendário de presença e folgas.
- **Topo com banner**: a imagem `Banner-Spaten.png.webp` ocupa o topo do site,
  com o relógio e o botão de sincronização por cima, no canto direito.

## Estrutura de arquivos

```
.
├─ index.html              página única do app
├─ Banner-Spaten.png.webp  imagem do topo
├─ assets/
│  ├─ css/
│  │  ├─ styles.css        base visual (painel, cards, relatório)
│  │  └─ panel.css         painel do dia, turnos e banco
│  └─ js/
│     ├─ config.js         URL e chave do Supabase (você preenche)
│     ├─ cloud.js          login e sincronização (REST, sem SDK)
│     └─ app.js            regras do ponto, calendário e telas
├─ supabase/
│  └─ schema.sql           tabelas e regras de segurança (RLS)
├─ README.md
├─ .nojekyll               evita o processamento do Jekyll no Pages
└─ .gitignore
```

## Rodar na sua máquina

Não precisa de instalação. Use qualquer servidor de arquivos estáticos:

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:4173`. Abrir o `index.html` direto pelo disco também
funciona, mas o servidor é mais fiel ao GitHub Pages.

## Ligar o banco de dados (5 minutos)

O banco é o **Supabase** (Postgres com API REST e login). O plano gratuito é
suficiente para uso pessoal.

1. Crie uma conta e um projeto em <https://supabase.com>.
2. No projeto, abra **SQL Editor**, cole todo o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Isso cria as tabelas `jornada_estado` (documento JSON) e `jornada_fotos`,
   com RLS ligado: cada usuário só lê e grava as próprias linhas.
3. Abra **Project Settings → API** e copie **Project URL** e **anon public key**.
4. Cole as duas em [`assets/js/config.js`](assets/js/config.js):

   ```js
   window.JORNADA_CONFIG = {
     supabaseUrl: 'https://SEU-PROJETO.supabase.co',
     supabaseAnonKey: 'eyJhbGciOi...',
   };
   ```

5. Abra o app, clique no selo de nuvem no topo, escolha **Criar conta** com
   e-mail e senha (mínimo 6 caracteres).
   - Se o Supabase pedir confirmação de e-mail, confirme pelo link recebido.
   - Para testes, você pode desligar a confirmação em
     **Authentication → Providers → Email**.

Depois disso o app lê o banco ao abrir e envia cada mudança. O selo no topo
mostra **Nuvem** quando está tudo salvo no banco, **Sincronizando…**,
**Offline · salvo aqui** ou **Aguardando envio**. Sem banco configurado, ele
mostra **Local**.

> A chave `anon` é pública de propósito. Quem protege os dados são as políticas
> de RLS do `schema.sql`. Nunca coloque a chave `service_role` no site.

### Como a sincronização evita perda de dados

- O documento inteiro é gravado em uma linha por usuário, com um contador
  `rev`. A gravação só passa se o `rev` do banco for o mesmo que você leu;
  se outro aparelho salvou antes, o app busca de novo e mescla.
- A mescla é por item: pessoas, dias de calendário e pontos. Vence o registro
  mais recente (`updatedAt` e `at`).
- Remoções viram "lápides" por 120 dias, para um item apagado num aparelho não
  voltar do outro.
- As fotos ficam em tabela separada (`jornada_fotos`), uma linha por ponto, para
  o documento principal ficar pequeno.

## Publicar no GitHub Pages

1. Crie um repositório vazio no GitHub (pode ser público).
2. No terminal, dentro desta pasta:

   ```bash
   git init
   git add .
   git commit -m "Gestão de Jornada: painel, ponto por turnos e banco de dados"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/gestao-de-jornada.git
   git push -u origin main
   ```

3. No repositório, abra **Settings → Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**,
   branch `main` e pasta `/ (root)`. Salve.
5. Em 1 a 2 minutos o app fica em
   `https://SEU-USUARIO.github.io/gestao-de-jornada/`.

O arquivo `.nojekyll` já está no repositório, então o Pages serve os arquivos
como estão. Não há passo de build.

Se mudar a URL ou a chave do Supabase depois, edite `assets/js/config.js`,
faça commit e push: o Pages atualiza sozinho.

## Uso diário

- **Painel**: mostra o dia de hoje (trabalhando, ponto fechado ou sem ponto),
  o cronômetro do turno aberto, quatro indicadores do mês e o gráfico de horas
  por dia.
- **Batida rápida**: botão **Bater entrada/saída agora** no painel.
- **Relatório**: clique no seu card. Altere o mês nas setas do calendário.
  - Para marcar folga/feriado, escolha o modo (Trabalhado, Folga, Folga abono,
    Feriado/DSR, Limpar) e clique no dia.
  - Para registrar horários, use **Novo ponto**: adicione turnos, use **Agora**
    para o horário atual ou **Repetir último dia** para copiar o dia anterior.
  - **CSV** baixa a planilha do mês exibido.
- **Backup**: selo de nuvem → **Exportar JSON** / **Importar JSON**.
  A importação mescla o arquivo com os dados atuais, sem apagar nada.

## Regras de cálculo

- Jornada de referência: **8h por dia com ponto**.
- Cada turno conta do início ao fim. Um turno que termina antes de começar
  atravessa a meia-noite (turno noturno).
- Pausas = soma dos intervalos entre turnos.
- Saldo do mês = horas trabalhadas − 8h por dia com ponto − 8h por folga normal.
- Folga abono e feriado/DSR **não** debitam horas.
- Feriado/DSR pode ser marcado junto com um dia trabalhado (feriado trabalhado).

## Dados e privacidade

- Sem conta no banco, tudo fica no `localStorage` deste navegador.
- Com conta, o documento e as fotos ficam no seu projeto Supabase, protegidos
  por RLS (`auth.uid() = user_id`).
- A sessão fica no navegador e é renovada automaticamente. **Sair da conta**
  não apaga os dados locais.
- Limite por foto: o app reduz a imagem para caber em cerca de 100 KB.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| Selo mostra "Local" | `config.js` vazio | Preencha URL e chave anon |
| "Sem conexão com o banco" | Internet ou projeto pausado | Verifique a rede e se o projeto Supabase está ativo |
| "Sessão expirou" | Token vencido | Entre novamente pelo selo de nuvem |
| "O banco recusou o primeiro salvamento" | SQL não rodado | Rode `supabase/schema.sql` no SQL Editor |
| Conta criada, mas não entra | Confirmação de e-mail ligada | Confirme o e-mail ou desligue a confirmação |
| Página sem estilo no Pages | Caminho errado | Mantenha a pasta `assets/` na raiz do repositório |

## Licença

Uso pessoal e livre. Sem garantias.
