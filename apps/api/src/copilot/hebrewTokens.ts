/** The Hebrew hyphen and two other marks inside the niqqud range that separate words. */
const SEPARATORS = /[\u05BE\u05C0\u05C3]/g;
const NIQQUD = /[\u0591-\u05C7]/g;
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const WORD = /[\p{L}\p{N}]+/gu;
const PREFIXED = /^[והבלמשכ][א-ת]{3,}$/;

/**
 * Words for keyword search in Hebrew with English terms: lower case, no niqqud, final letters folded. A Hebrew word that
 * may carry a prefix (ו, ה, ב, ל, מ, ש, כ) also counts without it, so "בתרמיל" finds "תרמיל".
 */
export function hebrewTokens(text: string): string[] {
  const words = text.normalize('NFC').replace(SEPARATORS, ' ').replace(NIQQUD, '').toLowerCase().match(WORD) ?? [];
  return words.flatMap((w) => {
    const word = w.replace(/[ךםןףץ]/g, (c) => FINALS[c]);
    return PREFIXED.test(word) ? [word, word.slice(1)] : [word];
  });
}
