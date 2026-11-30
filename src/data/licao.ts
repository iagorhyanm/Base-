import type { Lesson } from "../types";

/**
 * CONTEÚDO DA LIÇÃO DA SEMANA
 *
 * Edite só este arquivo a cada semana. Troque os textos entre colchetes
 * pelo conteúdo da lição. Não mude os campos `key` e `weekday`.
 */
export const licao: Lesson = {
  quarter: "[Nº] trimestre",
  number: "[Nº]",
  title: "[TÍTULO DA LIÇÃO DA SEMANA]",
  dates: "[DATAS]",
  verse: "[VERSO PARA MEMORIZAR]",
  verseRef: "[REFERÊNCIA]",
  teacher: "[PROFESSOR(A)]",
  room: "[SALA DA BASE]",
  discussion: ["[PERGUNTA 1]", "[PERGUNTA 2]"],
  days: [
    {
      key: "sabado",
      name: "Sábado à tarde",
      weekday: 6,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de sábado à tarde. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
    {
      key: "domingo",
      name: "Domingo",
      weekday: 0,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de domingo. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
    {
      key: "segunda",
      name: "Segunda",
      weekday: 1,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de segunda. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
    {
      key: "terca",
      name: "Terça",
      weekday: 2,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de terça. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
    {
      key: "quarta",
      name: "Quarta",
      weekday: 3,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de quarta. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
    {
      key: "quinta",
      name: "Quinta",
      weekday: 4,
      title: "[TÍTULO DO DIA]",
      reading: "[TEXTOS BÍBLICOS DO DIA]",
      text: "[Trecho do estudo de quinta. O texto da lição entra aqui.]",
      question: "[PERGUNTA DA LIÇÃO]",
    },
  ],
};

/**
 * Modelos de momentos do Painel Ao Vivo. O coordenador pode editar antes de lançar.
 */
export const modelosAoVivo = {
  enquete: {
    question: "Qual dia da lição dessa semana mais falou com você?",
    options: ["[Dia ou tema 1]", "[Dia ou tema 2]", "[Dia ou tema 3]"],
  },
  quiz: {
    question: "[PERGUNTA SOBRE A LIÇÃO DA SEMANA]",
    options: ["[Opção A]", "[Opção B]", "[Opção C]"],
    correctIndex: 1,
  },
  pergunta: {
    question: "Em uma palavra: o que você leva da lição de hoje?",
    options: [] as string[],
  },
  aviso: {
    question: "Intervalo de 5 min. Na volta, discussão em grupos!",
    options: [] as string[],
  },
  oracao: {
    question: "Envelope de oração: escreva seu pedido. Alguém da Base vai orar por você a semana toda.",
    options: [] as string[],
  },
};
