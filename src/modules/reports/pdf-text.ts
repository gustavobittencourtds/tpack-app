/**
 * A fonte padrão do PDF só tem os caracteres do Windows-1252. Um único caractere fora dele, como um
 * emoji ou "→", deixa a linha inteira ilegível. Por isso, todo texto do PDF passa por aqui.
 */
const UNSUPPORTED = /[^\n\u0020-\u007e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu;

const EMOJI = /(?:\p{Regional_Indicator}{2}|[0-9#*]\ufe0f?\u20e3|\p{Extended_Pictographic})/u;
/** Um emoji pode juntar vários caracteres: tom de pele, variação e outros emojis. */
const EMOJI_SEQUENCE = new RegExp(
  `${EMOJI.source}(?:[\\ufe0e\\ufe0f\\u200d\\u{1f3fb}-\\u{1f3ff}\\u{e0020}-\\u{e007f}]|${EMOJI.source})*`,
  "gu",
);

const REPLACEMENTS: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "↔": "<->",
  "⇒": "=>",
  "≥": ">=",
  "≤": "<=",
  "≠": "!=",
  "≈": "~",
  "−": "-",
  "‐": "-",
  "‑": "-",
  "―": "—",
  "′": "'",
  "″": '"',
  "✓": "[ok]",
};

function replaceUnsupported(character: string) {
  const replacement = REPLACEMENTS[character];
  if (replacement) return replacement;
  // Espaços especiais viram espaço comum. Marcas invisíveis e de controle somem.
  if (/\s/u.test(character)) return " ";
  if (/[\p{C}\p{M}]/u.test(character)) return "";
  // Letras de outros idiomas perdem só o acento que a fonte não tem, como em "ș".
  const base = character.normalize("NFKD").replace(/\p{M}/gu, "");
  return base.replace(UNSUPPORTED, "") || "?";
}

export function pdfText(text: string) {
  return (
    text
      .replace(/\r\n?/g, "\n")
      // Alguns celulares enviam a letra e o acento separados.
      .normalize("NFC")
      .replace(EMOJI_SEQUENCE, (sequence) =>
        // "©", "®" e "™" contam como emoji no Unicode, mas a fonte tem os três. As setas também contam.
        [...sequence].every(
          (character) => character.search(UNSUPPORTED) === -1 || character in REPLACEMENTS,
        )
          ? sequence
          : "[emoji]",
      )
      .replace(UNSUPPORTED, replaceUnsupported)
  );
}
