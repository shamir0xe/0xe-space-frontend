export type Completion = {
  line: string;
  cursor: number;
  /** Set when several names fit and there's nothing more to fill in: the ones to list. */
  candidates?: string[];
};

const commonPrefix = (words: string[]): string => {
  let prefix = words[0] ?? "";
  for (const w of words) while (!w.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
};

/**
 * Tab, like bash, for the command name (the first word, before the cursor):
 * one match is filled in with a space after it, several are filled in up to
 * where they differ, and when that adds nothing they're returned to list.
 * Returns null when there is nothing to do.
 */
export const complete = (line: string, cursor: number, names: readonly string[]): Completion | null => {
  const before = line.slice(0, cursor);
  const lead = before.length - before.trimStart().length;
  const word = before.slice(lead);
  // Only the command name: nothing but spaces before it, and the cursor at its end.
  if (/\s/.test(word)) return null;
  const after = line.slice(cursor);
  if (after !== "" && !/^\s/.test(after)) return null;

  const matches = [...new Set(names)].filter((n) => n.startsWith(word)).sort();
  if (matches.length === 0) return null;
  const fill = (text: string) => {
    const head = line.slice(0, lead) + text;
    return { line: head + after, cursor: head.length };
  };
  if (matches.length === 1) {
    const name = matches[0];
    // "flash-card" -> "flash-card " (or just past the space that's already there).
    if (after.startsWith(" ")) return { ...fill(name), cursor: lead + name.length + 1 };
    return fill(name + " ");
  }
  const prefix = commonPrefix(matches);
  if (prefix.length > word.length) return fill(prefix);
  return { line, cursor, candidates: matches };
};
