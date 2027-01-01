/** The Hebrew hyphen and two other marks inside the niqqud range that separate words. */
const SEPARATORS = /[\u05BE\u05C0\u05C3]/g;
const NIQQUD = /[\u0591-\u05C7]/g;
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const WORD = /[\p{L}\p{N}]+/gu;
const PREFIXED = /^[והבלמשכ][א-ת]{3,}$/;

/** Words that make a sentence a question or hold it together, and say nothing about its subject. */
const FUNCTION_WORDS = new Set(
  `מה מהו מהי מי איך כיצד למה מדוע מתי איפה היכן איזה איזו אילו האם כמה את של על עם בלי או אם כי אז גם רק אבל אני אתה את אתם אנחנו הוא היא הם הן
   זה זאת זו אלה יש אין לא כן לי לך לו לה לנו להם אותו אותה אותם שלי שלנו צריך צריכה צריכים אפשר יכול יכולה רוצה בין כל כמו יותר מאוד בעצם בכלל באמת תמיד
   תסביר הסבר תן תני תנו לראות להיות היה היתה the a an of to in on is are was do does how what why when where which who can could i you it and or for with`
    .split(/\s+/)
    .map((w) => hebrewTokens(w)[0]),
);

/** The words of a question that say what it is about; all of them when it has no others. */
export function questionTokens(question: string): string[] {
  const words = question.split(/\s+/).map(hebrewTokens);
  const content = words.filter(([word]) => !FUNCTION_WORDS.has(word));
  return (content.some((w) => w.length > 0) ? content : words).flat();
}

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
