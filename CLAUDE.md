# Base Jovem

App da classe de jovens da Escola Sabatina da Comunidade 21. Vite + React + TypeScript. Dados no PocketBase da Hostinger (`base.bylab21.com/api`), acessados só por `src/data/store.ts`.

## Hospedagem

- Todos os sites novos são publicados na **Hostinger** (domínio bylab21.com, um subdomínio por app).
- Não usar a Vercel para sites novos. O BibleRats (repositório bd-) continua na Vercel só até ser migrado.
- Não usar Supabase em apps novos. Banco, login e arquivos: PocketBase da Hostinger (criado por site no hPanel/API).
- Este app: `base.bylab21.com`, Node.js/Vite, saída em `dist`. Cada push na `main` publica sozinho.
- Tabelas do PocketBase: `scripts/pocketbase-setup.mjs` (idempotente). A senha do superusuário nunca vai para o repositório; se precisar, redefina pela Hostinger.
- O realtime do PocketBase da Hostinger hoje responde "Invalid realtime client"; o app cai para consulta periódica (`startPolling` em `store.ts`).
- Testes da sessão de nuvem: Node precisa de `NODE_USE_ENV_PROXY=1`; o Playwright precisa de `proxy: { server: HTTPS_PROXY, bypass: "localhost" }`.

## Vocabulário

- Use "PG" ou "pequeno grupo", nunca "célula".
- Não existe escala, ministério nem serviço no app.
- Use "sábado", "Escola Sabatina", "lição", "classe" e "verso para memorizar".
- Conteúdo da lição só com placeholders em `src/data/licao.ts`. Não inventar nem copiar texto oficial da lição.
- Sem emoji na interface.
