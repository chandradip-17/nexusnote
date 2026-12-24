const STOP = new Set(
  `a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could did do does doing don't down during each even every few for from further get gets got had has have having he her here hers him his how i i'm if in into is isn't it it's its itself just let let's like made make makes many may me might more most much must my need needs no nor not now of off on once one only or other our ours out over own per really same say says she should so some still such than that that's the their theirs them then there these they they're this those through to too two under until up us use used uses using very via was wasn't way we we're well were what what's when where which while who whom why will with within without won't would yes yet you you're your yours`.split(/\s+/),
);

/** Light suffix stripping: enough to unify plurals and common verb forms without a full stemmer. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (w.length > 3 && /([bdgmnprt])\1$/.test(w)) w = w.slice(0, -1);
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

export const isStop = (word: string) => STOP.has(word);

export const words = (text: string): string[] =>
  text.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? [];

/** Content-bearing stems, in order. */
export const terms = (text: string): string[] => words(text).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);

/** Every stem (stop words included), padded so phrases can be found with `includes(" a b ")`. */
export const stemLine = (text: string): string => ` ${words(text).map(stem).join(" ")} `;

const ABBREVIATION = /\b(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|approx|no|inc)\.$/i;

export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    let start = 0;
    for (const match of line.matchAll(/[.!?]+["”')\]]*\s+(?=["“'(\[]?[\p{Lu}\p{N}])/gu)) {
      const end = match.index + match[0].length;
      const piece = line.slice(start, end).trim();
      if (ABBREVIATION.test(piece)) continue;
      if (piece) out.push(piece);
      start = end;
    }
    const rest = line.slice(start).trim();
    if (rest) out.push(rest);
  }
  return out;
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** True when `quote` appears in `text`, ignoring case, punctuation and whitespace. */
export function containsQuote(text: string, quote: string): boolean {
  const needle = squash(quote);
  return needle.length > 0 && ` ${squash(text)} `.includes(` ${needle} `);
}
