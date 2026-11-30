# Base Jovem · Comunidade 21

App da **Base Jovem**, a classe de jovens da Escola Sabatina da Comunidade 21. É uma rede social só da classe: lição da semana, classe de sábado, PGs (pequenos grupos), mural de oração e momentos ao vivo durante a programação, incluindo o **Envelope de oração** e o **Base Root**, um quiz ao vivo no telão.

- **Sem login.** Na primeira vez, o jovem escolhe um apelido (e o PG). O aparelho ganha um `deviceId` guardado nele. O apelido pode ser trocado no Perfil.
- **Tudo na Hostinger:** o app em `base.bylab21.com` e o servidor (Node + MySQL) em `api-base.bylab21.com`.
- **Modo demo:** sem `VITE_API_URL`, tudo roda no próprio navegador (localStorage + BroadcastChannel). Dá para testar numa máquina só, com várias abas. No modo demo, cada aba é um "aparelho".

## Estrutura

```
src/                 app (Vite + React + TypeScript)
  data/
    api.ts           fala com o servidor ou roda o núcleo no navegador (demo); relógio do servidor; tempo real
    store.ts         camada de dados das telas (as telas só usam isto)
    demo-store.ts    banco do modo demo (localStorage)
    licao.ts         conteúdo da lição (edite aqui)
  pages/             telas; pages/root/ = Base Root
  components/envelope/  envelope 3D, raspadinha e painel do Envelope de oração
shared/core.js       TODA a regra de negócio (pontuação, sorteio, permissões). Roda no servidor e no modo demo.
server/
  index.js           servidor HTTP (sem framework): /api/rpc, /api/stream (tempo real), /api/files
  mysql-store.js     acesso ao MySQL
  migrations/        SQL das tabelas (rodam sozinhas quando o servidor inicia)
scripts/teste-servidor.mjs   teste de ponta a ponta do servidor
```

## Rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
npm run dev          # app em modo demo: http://localhost:5173
```

Para usar o servidor local também, é preciso um MySQL/MariaDB:

```bash
DB_USER=... DB_PASSWORD=... DB_NAME=... COORD_PIN=2121 npm run server    # porta 3001
echo "VITE_API_URL=http://localhost:3001" > .env.local
npm run dev
API=http://localhost:3001 PIN=2121 node scripts/teste-servidor.mjs        # teste completo
```

## Variáveis de ambiente

Veja `.env.example`.

| Onde | Variável | Para quê |
| --- | --- | --- |
| App | `VITE_API_URL` | Endereço do servidor. Sem ela, modo demo. |
| App | `VITE_COORD_PIN` | PIN do modo coordenador. |
| Servidor | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Banco MySQL da Hostinger (do servidor, use `127.0.0.1`). |
| Servidor | `COORD_PIN` | O mesmo PIN. O servidor recusa ações de coordenador sem ele. |
| Servidor | `ALLOWED_ORIGINS` | Endereços do app que podem chamar o servidor. |

As variáveis `VITE_*` entram no app na hora do build: depois de mudar, publique de novo. A senha do banco fica só nas variáveis do servidor na Hostinger, nunca no repositório.

## Servidor na Hostinger (setup)

1. **Banco:** no hPanel, crie um banco MySQL (nome, usuário e senha).
2. **Site do servidor:** crie o site `api-base.bylab21.com` como **Node.js**, ligado a este repositório (branch `main`):
   - arquivo de entrada: `server/index.js`;
   - sem comando de build (o servidor não precisa de build).
3. **Variáveis do servidor:** `DB_*`, `COORD_PIN` e `ALLOWED_ORIGINS=https://base.bylab21.com`.
4. **App:** no site `base.bylab21.com` (Vite, saída `dist`), defina `VITE_API_URL=https://api-base.bylab21.com` e `VITE_COORD_PIN` e publique de novo.
5. **Migrações:** os arquivos de `server/migrations/` rodam sozinhos toda vez que o servidor inicia. Eles só criam o que falta, então podem rodar de novo sem problema. Na primeira vez, o servidor também cria a agenda, os PGs, o aviso inicial e um quiz de exemplo.

**Tempo real:** cada aparelho fica conectado em `/api/stream` (Server-Sent Events) e recebe na hora o que mudou. Se a conexão cair ou não abrir, o app pergunta "o que mudou?" a cada 1,5 s. O servidor consulta a tabela `changes`, então funciona mesmo que a Hostinger rode mais de um processo.

**Relógio sincronizado:** o servidor grava quando cada pergunta começou (`questionStartedAt`). Cada aparelho calcula a diferença entre o próprio relógio e o do servidor e mostra o tempo restante com base nisso. A pergunta fecha pelo relógio do servidor, que também recusa respostas fora do tempo.

## Modo coordenador (PIN)

Ligue em **Perfil › Configurações › Modo coordenador** ou abra o app com `?coord=1` (por exemplo `/ao-vivo?coord=1`). O app pede o PIN (`VITE_COORD_PIN`). O modo vale só para a aba onde foi ligado. `?coord=0` desliga.

> **Atenção: o PIN não é segurança de verdade.** Ele só evita que alguém lance um momento sem querer. Como não há login, quem souber o PIN consegue coordenar.

O coordenador usa:
- **Painel Ao Vivo** (`/ao-vivo`): enquete, quiz da lição, pergunta aberta, aviso e **Envelope de oração**.
- **Base Root** (`/root`): quizzes no telão.

## Telão

- **Momentos ao vivo:** abra `/telao` no computador do projetor. Não precisa de apelido nem de PIN.
- **Base Root:** quando o coordenador toca em **Iniciar ao vivo**, o telão abre em `/root/telao/:id`. Para comandar o jogo, o computador precisa do PIN. O coordenador avança com os botões ou com **espaço** / **→**.

## Base Root: como criar um quiz

1. Ligue o modo coordenador e abra **`/root`** (ou Perfil › Base Root) › **Criar quiz**.
2. Dê um nome ao quiz e adicione perguntas na lista da esquerda. Arraste (ou use as setas) para reordenar.
3. Em cada pergunta, escolha:
   - **tipo:** Quiz (2 a 4 opções) ou Verdadeiro ou falso;
   - **tempo:** 10, 20, 30 ou 60 s;
   - **pontos:** Normal (1000), Dobro (2000) ou Sem pontos;
   - **imagem:** opcional.
4. Marque a resposta certa no círculo (dá para marcar mais de uma).
5. **Salvar rascunho** guarda o quiz. **Iniciar ao vivo** cria o jogo e abre o telão.

No jogo:
- **Entrada:** quando a sala abre, todo mundo com o app recebe o convite ("Quero jogar" ou "Só vou assistir"). Quem não tem o app entra em `/root/entrar` com o código de 4 dígitos do telão.
- **Pontuação** (calculada no servidor): `round(pontos × (1 − tempo_gasto ÷ tempo_limite ÷ 2))`, mais um bônus de sequência de +100 por acerto seguido a partir do 2º (no máximo +500). Erro ou tempo esgotado vale 0 e zera a sequência.
- **Conquista:** quem fica no top 3 ganha a conquista **Pódio do Base Root** no perfil.

## Envelope de oração

O coordenador lança **Envelope de oração** no Painel Ao Vivo e comanda as 3 fases:

1. **Coleta:** cada jovem abre o envelope, escreve o pedido (anônimo) e escolhe se o nome é revelado no sábado seguinte. O painel mostra os pedidos **sem nome**, com "ocultar" para tirar algo inadequado.
2. **Sorteio:** o servidor entrega a cada pessoa o pedido de outra, nunca o próprio. Os pedidos ocultados ficam de fora. O pedido recebido fica salvo em **Mural de oração › Meus pedidos de oração**.
3. **Revelação (sábado seguinte):** no painel, em **Envelopes salvos**, toque em **Reabrir** e depois em **Liberar raspadinha pra todos**. Cada jovem raspa a área dourada para descobrir quem escreveu, ou vê a mensagem de anonimato. O painel mostra quantos já descobriram.

## Onde editar o conteúdo da lição

Em **`src/data/licao.ts`**: número, título, verso para memorizar, os 6 dias de estudo e os modelos do Painel Ao Vivo. Troque só os textos entre colchetes.

## Acessibilidade e movimento

Todas as animações (card ao vivo, envelope, raspadinha, pódio, confete) respeitam `prefers-reduced-motion`. Com movimento reduzido, elas aparecem sem giro e sem confete. A raspadinha também tem um botão "Revelar sem raspar" para leitores de tela.
