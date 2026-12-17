# Base Jovem · Comunidade 21

App da **Base Jovem**, a classe de jovens da Escola Sabatina da Comunidade 21. É uma rede social só da classe: lição da semana, classe de sábado, PGs (pequenos grupos), mural de oração e momentos ao vivo durante a programação, incluindo o **Envelope de oração** e o **Base Root**, um quiz ao vivo no telão.

- **Contas:** cada pessoa cria a conta com nome, e-mail, senha, telefone, cidade, bairro e se é adventista ou visita, e entra com e-mail e senha em qualquer aparelho. O PG é opcional, no Perfil.
- **No celular é obrigatório** adicionar o app à tela de início (iPhone e Android) e ativar as notificações.
- **Tags e acessos:** todo mundo entra como membro. A Diretoria (o telefone em `DIRECTOR_PHONES`) dá tags no dashboard `/direcao`. Cada tag (Coordenador, Professor ou outras criadas pela Diretoria) libera acessos: Painel Ao Vivo, Envelope de oração, Base Root, Grupos, notificações e painel de membros.
- **Grupos:** quem tem a permissão cria grupos de conversa e escolhe os membros.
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
  pages/             telas; pages/root/ = Base Root; pages/checkin/ = check-in e pontos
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
DB_USER=... DB_PASSWORD=... DB_NAME=... DIRECTOR_PHONES=94900000000 npm run server    # porta 3001
echo "VITE_API_URL=http://localhost:3001" > .env.local
npm run dev
API=http://localhost:3001 node scripts/teste-servidor.mjs        # teste completo (usa o telefone 94900000000 como Diretoria)
```

## Variáveis de ambiente

Veja `.env.example`.

| Onde | Variável | Para quê |
| --- | --- | --- |
| App | `VITE_API_URL` | Endereço do servidor. Sem ela, modo demo. |
| Servidor | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Banco MySQL da Hostinger (do servidor, use `127.0.0.1`). |
| Servidor | `DIRECTOR_PHONES` | Telefones (DDD + número) que recebem a tag Diretoria, separados por vírgula. |
| Servidor | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Chaves das notificações push (gere com `npx web-push generate-vapid-keys`). |
| Servidor | `ALLOWED_ORIGINS` | Endereços do app que podem chamar o servidor. |
| Servidor | `CHECKIN_SECRET` | Segredo que assina os QR Codes de check-in (texto aleatório longo). Se mudar, os QR impressos param de valer. |
| App | `VITE_CANVA_ENABLED` | `true` mostra a opção "Link do Canva" em Apresentações. Opcional. |
| Servidor | `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI`, `APP_URL` | Integração com o Canva (veja "Slides do Canva por link"). Opcional. |

As variáveis `VITE_*` entram no app na hora do build: depois de mudar, publique de novo. A senha do banco fica só nas variáveis do servidor na Hostinger, nunca no repositório.

## Servidor na Hostinger (setup)

1. **Banco:** no hPanel, crie um banco MySQL (nome, usuário e senha).
2. **Site do servidor:** crie o site `api-base.bylab21.com` como **Node.js**, ligado a este repositório (branch `main`):
   - arquivo de entrada: `server/index.js`;
   - sem comando de build (o servidor não precisa de build).
3. **Variáveis do servidor:** `DB_*`, `DIRECTOR_PHONES`, `VAPID_*` e `ALLOWED_ORIGINS=https://base.bylab21.com`.
4. **App:** no site `base.bylab21.com` (Vite, saída `dist`), defina `VITE_API_URL=https://api-base.bylab21.com` e publique de novo.
5. **Migrações:** os arquivos de `server/migrations/` rodam sozinhos toda vez que o servidor inicia. Eles só criam o que falta, então podem rodar de novo sem problema. Na primeira vez, o servidor também cria a agenda, os PGs, o aviso inicial e um quiz de exemplo.

**Tempo real:** cada aparelho fica conectado em `/api/stream` (Server-Sent Events) e recebe na hora o que mudou. Se a conexão cair ou não abrir, o app pergunta "o que mudou?" a cada 1,5 s. O servidor consulta a tabela `changes`, então funciona mesmo que a Hostinger rode mais de um processo.

**Relógio sincronizado:** o servidor grava quando cada pergunta começou (`questionStartedAt`). Cada aparelho calcula a diferença entre o próprio relógio e o do servidor e mostra o tempo restante com base nisso. A pergunta fecha pelo relógio do servidor, que também recusa respostas fora do tempo.

## Direção, tags e acessos

- **Cargos:** Diretor, Coordenador, Professor e Jovem (as tags Diretoria, Coordenador e Professor; sem nenhuma = Jovem). A liderança vê o escudo no Início e abre o **Admin da Base** (`/admin`). Só o Diretor troca cargos (`/admin/membros`); o servidor não deixa rebaixar o último Diretor.
- **Senha:** conta nova precisa de 15 caracteres ou mais (tipo 3 palavras) e não pode ser senha comum (`shared/senha.js`, conferido também no servidor). Contas antigas continuam entrando com a senha que têm.
- **Diretoria:** a conta com o telefone de `DIRECTOR_PHONES` vira Diretoria sozinha ao criar a conta ou entrar.
- **Dashboard** em `/direcao` (ou Perfil › Direção):
  - **Membros:** dados de cada um, se ativou as notificações, se instalou o app, as tags e "Gerar senha nova" para quem esqueceu.
  - **Tags:** crie tags e escolha o que cada uma permite. Quem tem a tag ganha os acessos na hora.
  - **Notificar:** manda notificação para toda a Base ou para quem tem uma tag.
  - **Limpeza** (só Diretoria): apaga feed, stories, agenda, oração, grupos, momentos ao vivo, Base Root, respostas, notificações ou contas antigas. Para confirmar, é preciso digitar a palavra que aparece na tela.

## Telão e controle remoto

Toda a projeção é comandada pelo celular. O computador só abre um link e fica em tela cheia; ninguém precisa clicar nele durante a programação.

**Parear (uma vez por computador):**
1. No computador do projetor, abra **`base.bylab21.com/telao`** e clique em **Tela cheia** (o botão aparece ao mexer o mouse). Não precisa de conta.
2. O telão mostra um **código de 4 dígitos** e um QR.
3. No celular, com uma conta que tenha a tag **Telão** (Diretoria, Coordenador e Professor já têm), abra **Perfil › Controle remoto** (ou `/controle`) e digite o código ou toque em **Ler o QR do telão**.

O computador guarda a sala ("Sala da Base"): se a página recarregar, o telão volta exatamente para o que estava mostrando. Se a Direção apagar os dados do telão, ele gera um código novo.

**No controle:**
- **Modos:** Tela inicial (logo e aviso do dia), Slides, Base Root, Enquete, Envelope de oração e Check-in QR. O modo no ar aparece marcado "NO TELÃO".
- **Voltar / Avançar** (botões grandes embaixo, com vibração):
  - Slides: slide anterior ou próximo.
  - Base Root: próxima etapa (lobby, pergunta, resultado, placar, pódio). O jogo só anda para a frente.
  - Enquete: Avançar encerra a votação; Voltar reabre.
  - Envelope: próxima fase (coleta, sorteio, revelação).
- **Base Root:** escolha um quiz e toque em **Liberar no telão e nos celulares**. Abre o lobby no telão e o convite nos celulares.
- **Enquete:** escolha uma enquete já feita ou crie uma rápida (pergunta e 2 a 4 opções). Dá para esconder o resultado no telão.
- **Tela preta:** pausa a projeção.
- **Vários professores:** mais de um pode parear, mas só um controla por vez. Os outros veem "Controlado por [nome]" e o botão **Assumir controle**.
- A tela do celular fica acesa enquanto o controle está aberto (onde o navegador permite).

O quiz, a pergunta aberta e o aviso lançados pela tela **Ao vivo** aparecem no telão quando o modo **Enquete** está no ar. O telão antigo do Base Root (`/root/telao/:id`) continua funcionando.

## Base Lyrics (programa de projeção)

Programa para o notebook do projetor (Windows e Mac, pasta `lyrics/`, Electron). Mostra letras, slides, Base Root, envelope, enquete e check-in no telão. Letras, slides baixados e avisos funcionam sem internet. Instalação: [`lyrics/COMO-INSTALAR.md`](lyrics/COMO-INSTALAR.md).

- **Sem instalar (navegador):** `base.bylab21.com/lyrics/ao-vivo` no computador (Chrome ou Edge), com a conta da liderança. Mesma tela do programa; o telão abre numa segunda janela (um clique deixa em tela cheia) e os celulares controlam pela internet. Precisa de internet e só uma aba por navegador. Serve para Chromebook e computadores onde não dá para instalar.
- **Janelas:** operador (biblioteca, ordem do sábado, telas da música, prévia, controles e QR) e telão em tela cheia no projetor. Teclado: ← →, 1 a 9, B, L, Esc.
- **Conta:** o programa fica logado numa conta da liderança e mostra "Conta de ..." em cima. Músicas, ordem do sábado, slides e quizzes são dessa conta e sincronizam.
- **Conectar o celular:** o cartão "Controle pelo celular" tem o QR e o PIN de 4 dígitos. O PIN só aparece ali (nunca no telão) e muda a cada encontro. Lendo o QR com o app logado numa conta de Diretor, Coordenador ou Professor: **Conectar e controlar** (operador, sem PIN). Sem conta: nome + PIN (líder: passa as telas e solta o quiz). No máximo 5 tentativas de PIN por minuto.
- **Controle pelo celular:** abas Ao vivo (tela atual e próximas, Anterior/Próxima, Tela preta, Logo, Limpar, Fundo), Músicas (busca e Nova), Slides, Base Root (abrir o quiz e conduzir as fases) e Ordem (arrastar, adicionar item; muda no computador na hora).
- **Fundo:** Verde Base, Preto, Noite, quatro "vídeos" gerados na hora (Partículas, Ondas, Luzes, Céu) e **+ vídeo** (MP4/WebM até 50 MB, em loop e sem som; no programa fica salvo no disco). **Escurecer fundo:** 0 a 80 %, padrão 40 %. Sincroniza entre computador e celular.
- **Celulares no Wi-Fi:** servidor local na porta 3021 (`/r`), com o PIN. O PIN do operador (em Configurações) faz tudo e serve para quando a internet cai.
- **Celulares fora do Wi-Fi:** `base.bylab21.com/r/<sala>` (conta da liderança ou nome + PIN). Os comandos passam pelo servidor (`lyricsCmd`) e o notebook busca e aplica (`lyricsPull`/`lyricsPush`).
- **No app:** `/lyrics` (músicas com partes VERSO/REFRÃO/PONTE/FINAL, tom e autor; montar o sábado arrastando). Quizzes e slides continuam em `/root` e `/slides`.
- **Sem internet:** tudo fica no SQLite do notebook; o que muda vai para uma fila com IDs fixos e sobe sozinho quando a internet volta.
- **Protocolo:** `shared/lyrics.js` (zod), usado pelo notebook, pelo servidor e pelo celular. Testes: `node --test scripts/teste-lyrics.mjs` e `cd lyrics && npm test`.
- **Rodar no computador:** `cd lyrics && npm install && npm start`. Sem Electron (só o motor e o servidor local): `npm run dev:engine` com `LYRICS_API` e `LYRICS_APP`.
- **Versão nova:** mude `version` em `lyrics/package.json` e crie a tag `vX.Y.Z`; o workflow `.github/workflows/lyrics.yml` gera os instaladores e publica no GitHub Releases. O programa se atualiza sozinho.

## Apresentações (slides)

Toda apresentação vira uma lista de imagens 1920×1080, uma por slide, para o controle passar slide por slide. Abra **`/slides`** (ou, no controle, Slides › **Nova apresentação**).

- **Slides da Base:** editor simples no app (título, subtítulo e cor).
- **PDF:** o PowerPoint e o Canva exportam PDF. A conversão acontece no próprio navegador de quem envia, com o progresso na tela ("Convertendo slide 3 de 12"). Não usa nada da Hostinger.
  - PowerPoint: **Arquivo › Exportar › PDF**.
  - Canva: **Compartilhar › Baixar › PDF padrão**.
- **Arquivo .pptx direto não é aceito:** a hospedagem da Hostinger não roda LibreOffice. O app explica como salvar em PDF.
- Animações e vídeos de dentro do PowerPoint ou do Canva não passam.

### Slides do Canva por link (opcional)

Com a integração ligada, o professor conecta a conta do Canva uma vez, cola o link do design e o app importa as páginas (Canva Connect API, um PNG por página). O token do Canva fica só no servidor.

1. Entre em [canva.com/developers](https://www.canva.com/developers) e crie uma integração (**Your integrations › Create an integration**).
2. Em **Scopes**, marque `design:meta:read` e `design:content:read`.
3. Em **Authentication › Redirect URLs**, adicione `https://api-base.bylab21.com/api/canva/callback`.
4. Copie o **Client ID** e gere o **Client secret**.
5. Nas variáveis do **servidor** na Hostinger, coloque:
   - `CANVA_CLIENT_ID`
   - `CANVA_CLIENT_SECRET`
   - `CANVA_REDIRECT_URI=https://api-base.bylab21.com/api/canva/callback`
   - `APP_URL=https://base.bylab21.com`
6. Nas variáveis do **app**, coloque `VITE_CANVA_ENABLED=true` e publique de novo.

Sem essas variáveis, a opção do Canva some e o caminho do PDF continua valendo. Antes de abrir para outras contas além da sua equipe, o Canva pode pedir que a integração passe por revisão.

## Base Root: como criar um quiz

1. Com uma conta que tenha acesso ao Base Root, abra **`/root`** (ou Perfil › Base Root) › **Criar quiz**.
2. Dê um nome ao quiz e adicione perguntas na lista da esquerda. Arraste (ou use as setas) para reordenar.
3. Em cada pergunta, escolha:
   - **tipo:** Quiz (2 a 4 opções) ou Verdadeiro ou falso;
   - **tempo:** 10, 20, 30 ou 60 s;
   - **pontos:** Normal (1000), Dobro (2000) ou Sem pontos;
   - **imagem:** opcional.
   - **Fundo do quiz** (botão em cima, ao lado de Salvar rascunho): imagem JPG, PNG, WebP ou GIF até 10 MB. Aparece no telão no lobby, nas perguntas e no resultado, escurecido 40 %.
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
   - **No telão** (modo Envelope de oração no controle): cada pedido enviado sobe no telão. No sorteio, os envelopes se juntam, embaralham e explodem para fora da tela; no "OLHA SEU CELULAR!" cada celular recebe o envelope no mesmo instante. O servidor sorteia no começo da animação, mas só entrega o pedido 8 s depois, pelo relógio do servidor.
3. **Revelação (sábado seguinte):** no painel, em **Envelopes salvos**, toque em **Reabrir** e depois em **Liberar raspadinha pra todos**. Cada jovem raspa a área dourada para descobrir quem escreveu, ou vê a mensagem de anonimato. O painel mostra quantos já descobriram.

## Check-in por QR Code e pontos

**Liderança** (quem tem o acesso "Check-in": Professor, Coordenador e Diretoria), em **Perfil › Check-in (liderança)** ou `/checkin/admin`:

1. **Novo QR Code:** nome, pontos, o local no mapa (arraste o pino ou use "Usar minha localização atual"), o raio, o dia e o horário. Opções: uma vez por pessoa, QR muda a cada 30 s, e pontos menores para quem chegar depois de um horário.
2. **Gerar QR Code** abre a exibição em tela cheia (`/checkin/exibir/:id`) para o telão ou um celular na entrada. O QR troca a cada 30 s, então foto ou print enviado para quem não está lá não funciona. A tela mostra quantos já chegaram.
3. **Versão pra imprimir** gera uma folha A4 com um QR fixo, que vale o período todo (a conferência de local e horário continua valendo).
4. O relatório mostra quem fez check-in, as tentativas recusadas e exporta CSV.

**Jovem:** o botão de QR no topo do feed (ou **Sábado › Fazer check-in**) abre a câmera. O app lê o QR, pega a localização só naquele momento e manda para o servidor, que confere a assinatura do QR, a janela de 30 s, o horário, se a pessoa já fez e a distância. O QR não leva pontos nem local, só um código assinado.

**Pontos** (`/pontos`): todo ponto do app fica no livro de pontos (`points_ledger`): check-in, Base Root (pódio 150/120/100, os outros pela pontuação), lição da semana completa (+30) e acerto no quiz ao vivo (+10). A tela mostra o total do trimestre, a posição na Base e o histórico.

**Testar no celular:** câmera e localização só funcionam em HTTPS (ou `localhost`). Teste no endereço publicado, ou rode `npm run dev -- --host` e abra por um túnel HTTPS (por exemplo `npx cloudflared tunnel --url http://localhost:5173`). No modo demo, a conferência roda no próprio navegador com um segredo de teste, e a tela mostra "modo demo".

## Onde editar o conteúdo da lição

Em **`src/data/licao.ts`**: número, título, verso para memorizar, os 6 dias de estudo e os modelos do Painel Ao Vivo. Troque só os textos entre colchetes.

## Acessibilidade e movimento

Todas as animações (card ao vivo, envelope, raspadinha, pódio, confete) respeitam `prefers-reduced-motion`. Com movimento reduzido, elas aparecem sem giro e sem confete. A raspadinha também tem um botão "Revelar sem raspar" para leitores de tela.

## Testar telão e celulares

- **No computador:** rode em modo demo (`npm run dev`, sem `VITE_API_URL`). Abra `/telao` numa aba e `/controle` em outra (cada aba é um aparelho; a primeira conta criada é Diretoria). Use outras abas para os jovens votarem ou mandarem pedidos no Envelope.
- **Com o servidor:** abra `/telao` no computador e `/controle` no celular. Para o envelope, use 3 celulares (ou abas anônimas) com contas diferentes enviando pedidos.
