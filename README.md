# Base Jovem · Comunidade 21

App da **Base Jovem**, a classe de jovens da Escola Sabatina da Comunidade 21. É uma rede social só da classe, com o foco na lição da semana, na classe de sábado, nos PGs (pequenos grupos) e nos momentos ao vivo durante a programação.

Esta é a **versão de teste (MVP)**:
- **Sem senha.** Na primeira vez, o jovem diz o nome e o PG. O acesso fica guardado no aparelho.
- **Tudo na Hostinger.** O site e o servidor de dados (PocketBase) ficam em `base.bylab21.com`. Não usa Supabase.

No ar em: <https://base.bylab21.com>. A Hostinger publica sozinha a cada envio para a branch `main`.

## Rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparecer (normalmente <http://localhost:5173>). No computador, o app usa o servidor de dados do ar (`https://base.bylab21.com`). Para usar outro, crie um `.env.local` com `VITE_PB_URL=https://outro-endereco`.

Para gerar a versão final: `npm run build` (sai na pasta `dist/`).

## Servidor de dados (PocketBase na Hostinger)

- **Painel do banco:** <https://base.bylab21.com/_/>. O login é o e-mail da conta da Hostinger. A senha não fica guardada em lugar nenhum: para trocar, use a opção de redefinir o superusuário do PocketBase na Hostinger.
- **Tabelas:** são criadas e atualizadas pelo script `scripts/pocketbase-setup.mjs`. Ele pode rodar quantas vezes quiser:

  ```bash
  PB_URL=https://base.bylab21.com PB_EMAIL=seu-email PB_PASSWORD=sua-senha node scripts/pocketbase-setup.mjs
  ```

  Na primeira vez, ele também cria a agenda, os PGs e o aviso inicial.
- **Agenda e PGs:** edite pelo painel do banco, nas tabelas `events` e `pgs`.
- **Contas:** cada aparelho cria uma conta na tabela `users`. Para tirar alguém, apague a conta no painel.
- **Tempo real:** o app tenta o tempo real do PocketBase. Hoje a Hostinger recusa essa conexão (erro "Invalid realtime client"), então o app consulta o servidor sozinho. O momento ao vivo é consultado a cada 2,5 s nas telas que mostram ele, e o resto a cada ~12 s, só para a tela aberta. Se a Hostinger passar a aceitar o tempo real, o app passa a usar sem mudar nada.
- O PocketBase da Hostinger **dorme quando ninguém usa**. A primeira abertura depois de um tempo parado pode levar alguns segundos. No sábado, abra o painel um pouco antes da classe.

## Modo coordenador e Painel Ao Vivo

O modo coordenador libera o **Painel Ao Vivo** (`/ao-vivo`), de onde se lançam enquetes, quizzes, perguntas abertas e avisos para todos.

Para ligar:
- **Perfil › Configurações › Modo coordenador**, ou
- abra o app com `?coord=1` no fim do endereço, por exemplo `https://base.bylab21.com/ao-vivo?coord=1` (e `?coord=0` desliga).

O modo vale só para a aba onde foi ligado e não tem senha nesta versão.

Para projetar na sala, abra `/telao` no computador do projetor. O telão não precisa de conta.

## Onde editar o conteúdo da lição

Tudo fica em **`src/data/licao.ts`**:
- número, título, datas, verso para memorizar e referência;
- quem dirige, sala e perguntas para discussão;
- os 6 dias de estudo (sábado à tarde a quinta): título, leitura bíblica, texto e pergunta;
- os modelos de momentos do Painel Ao Vivo.

Troque os textos entre colchetes, como `[TÍTULO DA LIÇÃO]`. Não mude os campos `key` e `weekday`. Ao trocar o número da lição, o progresso da semana de todo mundo recomeça.

## Camada de dados

Todas as telas leem e alteram os dados **só** por `src/data/store.ts` (`getFeed`, `toggleAmem`, `launchMoment`, `respondMoment` e as demais funções). Os tipos estão em `src/types.ts`.

## Estrutura

```
public/            manifest, service worker, ícones e .htaccess (rotas na Hostinger)
src/
  App.tsx          rotas
  styles.css       cores (tokens) e estilos
  types.ts         tipos dos dados
  data/
    licao.ts       conteúdo da lição (edite aqui)
    seed.ts        stories e valores fixos
    store.ts       camada de dados (PocketBase)
scripts/
  pocketbase-setup.mjs   cria as tabelas do PocketBase
  components/      barra inferior, card ao vivo, post, modal etc.
  pages/           uma tela por arquivo
```

## Telas

| Rota | Tela |
| --- | --- |
| `/` | Início / Feed |
| `/agenda` | Agenda |
| `/sabado` | Classe deste sábado |
| `/novo` | Criar post |
| `/licao` | Lição da semana |
| `/licao/:dia` | Estudo do dia (`sabado`, `domingo`, ... `quinta` ou `hoje`) |
| `/oracao` | Mural de oração |
| `/pg` | Chat do PG |
| `/perfil` | Perfil e configurações |
| `/notificacoes` | Notificações |
| `/ao-vivo` | Painel Ao Vivo (só com o modo coordenador) |
| `/telao` | Telão para projetar |
