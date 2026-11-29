# Base Jovem

App da classe de jovens da Escola Sabatina da Comunidade 21. Vite + React + TypeScript, dados em `src/data/store.ts` (localStorage por enquanto).

## Hospedagem

- Todos os sites novos são publicados na **Hostinger** (domínio bylab21.com, um subdomínio por app).
- Não usar a Vercel para sites novos. O BibleRats (repositório bd-) continua na Vercel só até ser migrado.
- Este app: `base.bylab21.com`, Node.js/Vite, saída em `dist`. Cada push na `main` publica sozinho.

## Vocabulário

- Use "PG" ou "pequeno grupo", nunca "célula".
- Não existe escala, ministério nem serviço no app.
- Use "sábado", "Escola Sabatina", "lição", "classe" e "verso para memorizar".
- Conteúdo da lição só com placeholders em `src/data/licao.ts`. Não inventar nem copiar texto oficial da lição.
- Sem emoji na interface.
