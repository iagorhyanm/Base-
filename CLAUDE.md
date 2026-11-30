# Base Jovem

App da classe de jovens da Escola Sabatina da Comunidade 21. Vite + React + TypeScript no app; servidor próprio em Node + MySQL.

## Arquitetura

- Toda regra de negócio fica em `shared/core.js` (permissões, pontuação do Base Root, sorteio do Envelope). Roda no servidor (`server/`) e no navegador no modo demo.
- As telas só falam com `src/data/store.ts`, que usa `src/data/api.ts` (servidor ou demo).
- Sem `VITE_API_URL`: modo demo (localStorage + BroadcastChannel, cada aba é um aparelho).
- Identidade sem login: `deviceId` + chave no aparelho, apelido editável.
- Teste do servidor: `API=... PIN=... node scripts/teste-servidor.mjs`.

## Hospedagem

- Todos os sites novos são publicados na **Hostinger** (domínio bylab21.com, um subdomínio por app).
- Não usar a Vercel para sites novos. O BibleRats (repositório bd-) continua na Vercel só até ser migrado.
- Não usar Supabase em apps novos.
- O PocketBase gerenciado da Hostinger não serve para tempo real (o realtime responde "Invalid realtime client") nem roda código próprio. Por isso o Base tem servidor Node próprio.
- App: `base.bylab21.com` (Vite, saída `dist`, variáveis `VITE_API_URL` e `VITE_COORD_PIN`). Servidor: `api-base.bylab21.com` (Node, entrada `server/index.js`, variáveis `DB_*`, `COORD_PIN`, `ALLOWED_ORIGINS`). Cada push na `main` publica os dois.
- Migrações em `server/migrations/` rodam sozinhas ao iniciar o servidor (idempotentes).
- Senhas só nas variáveis da Hostinger, nunca no repositório.
- Testes da sessão de nuvem: Node precisa de `NODE_USE_ENV_PROXY=1`; o Playwright precisa de `proxy: { server: HTTPS_PROXY, bypass: "localhost" }`.

## Vocabulário

- Use "PG" ou "pequeno grupo", nunca "célula".
- Não existe escala, ministério nem serviço no app.
- Use "sábado", "Escola Sabatina", "lição", "classe" e "verso para memorizar".
- Conteúdo da lição só com placeholders em `src/data/licao.ts`. Não inventar nem copiar texto oficial da lição.
- Sem emoji na interface.
