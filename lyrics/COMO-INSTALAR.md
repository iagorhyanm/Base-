# Base Lyrics: como instalar

O Base Lyrics é o programa de projeção da Base Jovem. Ele fica no notebook ligado ao projetor e mostra letras, slides, Base Root, envelope de oração e check-in no telão. As letras e os slides funcionam mesmo sem internet.

> **Não dá para instalar?** (Chromebook, computador da escola ou do trabalho.) Abra **base.bylab21.com/lyrics/ao-vivo** no Chrome, com a conta da liderança. É a mesma tela, só que precisa de internet. O botão **Abrir telão** abre o telão numa janela nova: arraste para o projetor e clique nela para ficar em tela cheia. Libere os pop-ups do site se o navegador pedir.

## 1. Baixar

Abra **github.com/iagorhyanm/base-/releases/latest** (ou, no app, **Base Lyrics › baixar o Base Lyrics**).

- **Windows:** baixe `BaseLyrics-Setup-<versão>.exe`.
- **Mac com chip Apple (M1 ou mais novo):** baixe `BaseLyrics-<versão>-arm64.dmg`.
- **Mac com Intel:** baixe `BaseLyrics-<versão>-x64.dmg`.

## 2. Instalar

**Windows**
1. Abra o arquivo baixado.
2. Se aparecer "O Windows protegeu o computador" (editor desconhecido), clique em **Mais informações › Executar assim mesmo**. Isso acontece porque o instalador ainda não tem assinatura paga.
3. Siga o instalador. O atalho **Base Lyrics** fica na área de trabalho e no menu Iniciar.
4. Na primeira vez, o Windows pergunta sobre a rede: marque **Redes privadas** e permita. Sem isso os celulares não conectam pelo Wi-Fi.

**Mac**
1. Abra o `.dmg` e arraste o **Base Lyrics** para **Aplicativos**.
2. Na primeira vez, clique com o botão direito no programa e escolha **Abrir** (o Mac avisa que o desenvolvedor não foi verificado).
3. Se o Mac perguntar sobre conexões de entrada, clique em **Permitir**.

## 3. Primeira vez

1. Clique em **Fora da nuvem · entrar** e entre com a sua conta da liderança (precisa da tag **Telão**). O programa baixa as músicas, a ordem do sábado, as apresentações e os quizzes.
2. Ligue o projetor como **tela estendida** (não espelhada) e clique em **Abrir telão**. Escolha o projetor. Da próxima vez o telão abre sozinho nele.
3. No cartão **Controle pelo celular** fica o QR e os PINs:
   - **PIN do operador:** faz tudo.
   - **PIN do líder:** só passa telas e solta quiz ou enquete.
   - Para trocar os PINs: engrenagem › **Gerar PINs novos**.

## 4. No sábado

- Monte a ordem pelo celular antes: app da Base › **Base Lyrics › Montar o sábado**.
- No notebook, escolha a ordem no topo.
- Teclado: **← →** passa tela, **1 a 9** vai direto, **B** tela preta, **L** logo, **Esc** limpa.
- Celulares no mesmo Wi-Fi: leiam o QR e digitem o PIN. Fora do Wi-Fi (com internet): o QR leva para `base.bylab21.com/r/<sala>`.
- Se a internet cair, continue normal: o que for mudado fica guardado e sobe sozinho quando voltar. Base Root, envelope e check-in precisam de internet.

## Atualizações

O programa procura versão nova ao abrir e a cada 6 horas e instala sozinho ao fechar. No Mac a atualização automática só funciona com o instalador assinado; sem assinatura, baixe a versão nova pelo mesmo link.

## Para quem cuida do código

- Gerar uma versão: mude `version` em `lyrics/package.json`, faça o commit e crie a tag igual (`v0.1.0`). O GitHub Actions (`.github/workflows/lyrics.yml`) gera os instaladores e publica a release.
- Assinatura (opcional): segredos `CSC_LINK` e `CSC_KEY_PASSWORD` no repositório (certificado do Windows ou do Mac) e, para o Mac, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` e `APPLE_TEAM_ID`.
