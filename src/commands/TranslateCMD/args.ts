export type TranslateArgs = {
  text: string;
  from?: string;
  to?: string;
  save: boolean;
};

/** translate [--from <lang>] [--to <lang>] [--no-card] <text>; flags can go anywhere. */
export const parseTranslateArgs = (args: string[]): TranslateArgs | string => {
  const out: TranslateArgs = { text: "", save: true };
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--from" || a === "--to") {
      const value = args[++i];
      if (!value || value.startsWith("--")) return `${a} needs a language, e.g. ${a} german`;
      out[a === "--from" ? "from" : "to"] = value;
    } else if (a === "--no-card") {
      out.save = false;
    } else if (a.startsWith("--")) {
      return `unknown option ${a}`;
    } else {
      words.push(a);
    }
  }
  out.text = words.join(" ");
  if (!out.text) return "what should I translate?";
  return out;
};
