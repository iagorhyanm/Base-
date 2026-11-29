# Base Jovem · Comunidade 21

App da **Base Jovem**, a classe de jovens da Escola Sabatina da Comunidade 21. É uma rede social só da classe, com o foco na lição da semana, na classe de sábado, nos PGs (pequenos grupos) e nos momentos ao vivo durante a programação.

Esta é a **versão de teste (MVP)**:
- Não tem login. O app abre direto no Feed, como se houvesse um único usuário.
- Não tem servidor. Tudo fica salvo no próprio navegador (`localStorage`).

No ar em: <https://base.bylab21.com> (Hostinger, publica sozinho a cada envio para a branch `main`).

## Rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparecer (normalmente <http://localhost:5173>). Para gerar a versão final: `npm run build` (sai na pasta `dist/`).

## Modo coordenador e Painel Ao Vivo

O modo coordenador libera o **Painel Ao Vivo** (`/ao-vivo`), de onde se lançam enquetes, quizzes, perguntas abertas e avisos para todos.

Para ligar, use um destes caminhos:
- **Perfil › Configurações › Modo coordenador**, ou
- abra o app com `?coord=1` no fim do endereço, por exemplo `http://localhost:5173/ao-vivo?coord=1` (e `?coord=0` desliga).

O modo vale **só para a aba onde foi ligado**. Assim dá para testar com duas abas no mesmo navegador:

1. Aba 1: `/?coord=1`, depois toque no ícone de rádio no topo (ou vá em `/ao-vivo`).
2. Aba 2: `/`, como jovem.
3. Na aba 1, toque em **Lançar pra todos agora**. O card "AO VIVO NA BASE" aparece na aba 2 na hora, sem recarregar.
4. Vote na aba 2 e veja as porcentagens mudarem no painel.

Para projetar na sala, abra `/telao` no computador do projetor. Ele mostra a pergunta e o resultado em tela cheia.

> **Modo demonstração:** enquanto um momento está no ar, a aba do coordenador simula uma classe de 30 jovens respondendo, para o painel não ficar vazio. Para desligar, apague a linha que chama `startDemoClass()` em `src/App.tsx` e mude `JOVENS_DE_EXEMPLO` para `0` em `src/data/seed.ts`.

> **Importante:** sem servidor, as abas só conversam entre si **no mesmo navegador do mesmo aparelho**. Para o celular dos jovens receber o que o coordenador lança, é preciso ligar um backend (veja abaixo).

## Onde editar o conteúdo da lição

Tudo fica em **`src/data/licao.ts`**:
- número, título, datas, verso para memorizar e referência;
- quem dirige, sala e perguntas para discussão;
- os 6 dias de estudo (sábado à tarde a quinta): título, leitura bíblica, texto e pergunta;
- os modelos de momentos do Painel Ao Vivo.

Troque os textos entre colchetes, como `[TÍTULO DA LIÇÃO]`. Não mude os campos `key` e `weekday`.

Os dados de exemplo (posts, agenda, pedidos de oração, chat do PG, notificações) ficam em `src/data/seed.ts`. Depois de mudar esse arquivo, use **Perfil › Restaurar dados de exemplo** para ver as mudanças.

## Onde ligar um backend depois

Todas as telas leem e alteram os dados **só** por `src/data/store.ts` (`getFeed`, `toggleAmem`, `launchMoment`, `respondMoment` e as demais funções). Para usar uma API ou o Supabase:

1. Reescreva as funções de `store.ts` mantendo os mesmos nomes e parâmetros.
2. Troque a sincronização entre abas (`BroadcastChannel`) por tempo real do servidor (por exemplo, Supabase Realtime) para o Painel Ao Vivo chegar a todos os celulares.
3. Os tipos dos dados estão em `src/types.ts`.

## Estrutura

```
public/            manifest, service worker, ícones e .htaccess (rotas na Hostinger)
src/
  App.tsx          rotas
  styles.css       cores (tokens) e estilos
  types.ts         tipos dos dados
  data/
    licao.ts       conteúdo da lição (edite aqui)
    seed.ts        dados de exemplo
    store.ts       camada de dados (localStorage + BroadcastChannel)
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
