/**
 * Força da senha (Criar conta). A mesma regra roda no app (medidor ao vivo)
 * e no servidor (que recusa a conta). Frase longa vale mais que símbolo.
 */
export const MIN_SENHA = 15;
export const SENHAS_COMUNS = [
  "123456", "1234567", "12345678", "123456789", "1234567890", "12345678910", "111111", "000000", "123123", "654321",
  "senha", "senha123", "senha1234", "minhasenha", "password", "password1", "password123", "qwerty", "qwerty123", "abc123", "abcdef",
  "iloveyou", "teamo", "admin", "admin123", "base21", "base2121", "basejovem", "comunidade21", "jesus", "jesuscristo", "jesusteama", "deusefiel", "deuseamor",
];

/** { nivel: "vazio" | "fraca" | "padrao" | "comum" | "forte", msg } */
export function forcaSenha(pw) {
  const s = String(pw ?? "");
  const low = s.toLowerCase().replace(/\s+/g, "");
  if (!s) return { nivel: "vazio", msg: "15+ caracteres. Tipo 3 palavras." };
  if (SENHAS_COMUNS.includes(low) || SENHAS_COMUNS.some((c) => c.length >= 6 && low.startsWith(c) && low.length - c.length <= 3)) return { nivel: "comum", msg: "Essa todo mundo usa. Tenta uma frase." };
  if (s.length >= MIN_SENHA) return { nivel: "forte", msg: "Forte. Frase longa vale mais que esperteza." };
  if (s.length >= 8 && /[0-9\W_]$/.test(s)) return { nivel: "padrao", msg: "Padrão comum. Tamanho vale mais que símbolo." };
  const n = Math.ceil((MIN_SENHA - s.length) / 5);
  return { nivel: "fraca", msg: `Fraca. Coloca mais ${n} ${n === 1 ? "palavra" : "palavras"}.` };
}
