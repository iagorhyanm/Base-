# Base Jovem

App da classe de jovens da Escola Sabatina da Comunidade 21. Vite + React + TypeScript no app; servidor próprio em Node + MySQL.

## Arquitetura

- Toda regra de negócio fica em `shared/core.js` (permissões, pontuação do Base Root, sorteio do Envelope). Roda no servidor (`server/`) e no navegador no modo demo.
- As telas só falam com `src/data/store.ts`, que usa `src/data/api.ts` (servidor ou demo).
- Sem `VITE_API_URL`: modo demo (localStorage + BroadcastChannel, cada aba é um aparelho).
- Contas com e-mail e senha (scrypt no servidor), sessão por aparelho. Diretoria pelo telefone em `DIRECTOR_PHONES`.
- Acessos por tags (`PERMS` em `shared/core.js`); a Diretoria edita no dashboard `/direcao`. Não existe mais PIN no app.
- Cargos = tags de sistema (`CARGO_TAG`: diretoria, coordenador, professor; sem nenhuma = jovem), `cargoOf` no core. `/admin` só para liderança; `/admin/membros` e `setCargo` só para o Diretor (o último Diretor não sai).
- Senha de conta nova: 15+ caracteres e fora da lista de comuns (`shared/senha.js`, usado no Login e no `signup`). Login estilingue em `src/pages/entrada/Entrar.tsx`.
- Arquivos grandes: `POST /api/files/big` + `PUT /api/files/big/:id/:n` (pedaços de 4 MB, tabela `file_chunks`, GET com Range). Vídeo até 50 MB, imagem até 10 MB. No app: `uploadBig` em `src/data/api.ts`.
- No celular: instalar o app e ativar notificações são obrigatórios (`src/pages/entrada/Gates.tsx`). Push com VAPID (`web-push`).
- Check-in: QR assinado com HMAC (`CHECKIN_SECRET` no servidor; demo usa "base21-demo"), janela de 30 s, distância e horário conferidos em `checkinDo`. Pontos só no `points_ledger` (via `addPoints`).
- Telão: `/telao` (sem conta) pareia com `/controle` (tag `telao`) por código de 4 dígitos; estado na coleção `screens`, comandos em `screenCmd` (`shared/core.js`). Os modos reaproveitam as telas do Base Root, check-in e envelope.
- Apresentações: só imagens 1920x1080 (`presentations`). PDF convertido no navegador (pdf.js); sem LibreOffice (a Hostinger não roda). Canva por link em `server/canva.js`, atrás de `VITE_CANVA_ENABLED`.
- Base Lyrics (`lyrics/`, Electron): núcleo do motor em `shared/lyrics-engine.js` (+ `shared/lyrics-cloud.js`), usado pelo programa (`lyrics/engine`, SQLite, fila `outbox`, servidor local node:http + `ws` na 3021, PIN operador/líder). Protocolo em `shared/lyrics.js` (zod), copiado para `lyrics/shared` no build. Na nuvem: ops `lyrics*`/`song*` em `shared/core.js` (sala = `screens`; comandos dos celulares em `lyrics_cmds`). No app: `/lyrics` (letras e ordem), `/r/:sala` (controle de fora do Wi-Fi) e `/lyrics/ao-vivo` (o programa no navegador: motor na aba, IndexedDB, telão em `/lyrics/telao-tela` por BroadcastChannel, CSS do programa só enquanto a tela está aberta). Modos da nuvem no telão do programa = iframe de `/telao?key=...&embed=1`. Celular: `lyricsRoomInfo` + `lyricsJoin` (conta da liderança = operador; nome + PIN = líder); PIN novo a cada dia, só no operador. Fundo (`BACKGROUNDS`, `screen.dim`, `screen.video`) em `src/pages/lyrics/Fundo.tsx`; o vídeo fica em `/api/files/...` ou `local:...` (só no programa, em `media/videos`). Instalador pelo workflow `lyrics.yml` (tag `v*`). `better-sqlite3`: `npm rebuild better-sqlite3` para testar no Node; `npx @electron/rebuild -f -w better-sqlite3` antes de empacotar.
- Envelope: o sorteio grava `revealAt` (drawnAt + 8 s); o pedido só chega aos celulares nessa hora, junto com o "OLHA SEU CELULAR!" do telão.
- Teste do servidor: `API=... node scripts/teste-servidor.mjs` (servidor com `DIRECTOR_PHONES=94900000000`).

## Hospedagem

- Todos os sites novos são publicados na **Hostinger** (domínio bylab21.com, um subdomínio por app).
- Não usar a Vercel para sites novos. O BibleRats (repositório bd-) continua na Vercel só até ser migrado.
- Não usar Supabase em apps novos.
- O PocketBase gerenciado da Hostinger não serve para tempo real (o realtime responde "Invalid realtime client") nem roda código próprio. Por isso o Base tem servidor Node próprio.
- App: `base.bylab21.com` (Vite, saída `dist`, variável `VITE_API_URL`). Servidor: `api-base.bylab21.com` (Node, entrada `server/index.js`, variáveis `DB_*`, `DIRECTOR_PHONES`, `VAPID_*`, `ALLOWED_ORIGINS`, `CHECKIN_SECRET`, opcionais `CANVA_*` e `APP_URL`). Cada push na `main` publica os dois.
- Migrações em `server/migrations/` rodam sozinhas ao iniciar o servidor (idempotentes).
- Senhas só nas variáveis da Hostinger, nunca no repositório.
- Testes da sessão de nuvem: Node precisa de `NODE_USE_ENV_PROXY=1`; o Playwright precisa de `proxy: { server: HTTPS_PROXY, bypass: "localhost" }`.

## Vocabulário

- Use "PG" ou "pequeno grupo", nunca "célula". O PG é só um campo opcional do perfil; conversas são nos Grupos.
- Não existe escala, ministério nem serviço no app.
- Use "sábado", "Escola Sabatina", "lição", "classe" e "verso para memorizar".
- Conteúdo da lição só com placeholders em `src/data/licao.ts`. Não inventar nem copiar texto oficial da lição.
- Sem emoji na interface.
