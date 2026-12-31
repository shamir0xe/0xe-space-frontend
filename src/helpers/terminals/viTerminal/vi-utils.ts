/** Any script's letter (Latin, Persian, ...) or a combining mark such as Persian vowel signs. */
export const isAlpha = (ch: string): boolean => /^[\p{L}\p{M}]$/u.test(ch);
export const isSpace = (ch: string): boolean => ch === " ";
export const isPunctuation = (ch: string): boolean =>
  "/\\;,.-_+=~:><\"'`$%^&*!@?#|".includes(ch);
export const isNumber = (ch: string): boolean => "0123456789".includes(ch);
export const isParanthesis = (ch: string): boolean => "{}()[]".includes(ch);
/** Persian digits, punctuation and the zero-width non-joiner (نیم‌فاصله). Counts in normal mode stay ASCII digits. */
export const isPersianSymbol = (ch: string): boolean => "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩،؛؟«»٪\u200c".includes(ch);

export const writable = (character: string): boolean =>
  character.length === 1 &&
  (isNumber(character) ||
    isAlpha(character) ||
    isSpace(character) ||
    isPunctuation(character) ||
    isParanthesis(character) ||
    isPersianSymbol(character));

const withinWord = (character: string): boolean => !isSpace(character);

export const viWord = (str: string, index: number, cnt: number): number => {
  const direction = cnt / Math.abs(cnt);
  if (index >= str.length) index = str.length - 1;
  if (index < 0) index = 0;
  const inRange = () => index < str.length && index >= 0;
  while (inRange() && cnt !== 0) {
    index += direction;
    while (inRange() && isSpace(str[index])) index += direction;
    while (inRange() && withinWord(str[index])) index += direction;
    cnt -= direction;
  }
  index -= direction;
  return index;
};

/**
 * Where `cnt` presses of vi's `w` lead from index: the start of the cnt-th
 * next word, or the end of the line (str.length) when there are no more words,
 * so `dw` on the last word deletes to the end of the line.
 */
export const viNextWordStart = (str: string, index: number, cnt: number): number => {
  let i = Math.max(0, index);
  for (let n = 0; n < cnt; n++) {
    while (i < str.length && !isSpace(str[i])) i++; // the rest of the current word
    while (i < str.length && isSpace(str[i])) i++; // the spaces after it
    if (i >= str.length) return str.length;
  }
  return i;
};

/**
 * Where vi's `cw` stops when the cursor is in a word: just past the end of the
 * cnt-th word, counting the current one, so the space after it is kept.
 */
export const viWordEnd = (str: string, index: number, cnt: number): number => {
  let i = Math.max(0, index);
  for (let n = 0; n < cnt; n++) {
    if (n > 0) while (i < str.length && isSpace(str[i])) i++; // the spaces before the next word
    while (i < str.length && !isSpace(str[i])) i++; // the word
  }
  return i;
};

export const viDelete = (
  str: string,
  initPos: number,
  endPos: number,
): [string, number] => {
  if (initPos > endPos) [initPos, endPos] = [endPos, initPos];
  return [str.slice(0, initPos) + str.slice(endPos, str.length), initPos];
};
