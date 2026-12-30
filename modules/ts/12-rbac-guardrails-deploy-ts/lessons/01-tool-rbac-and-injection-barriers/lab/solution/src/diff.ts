/** A piece of a text: "old" is only in the first one, and "new" only in the second one. */
export type Piece = { kind: "same" | "old" | "new"; text: string };

/** Compares two texts word by word, so that a person sees at once what has changed. All "same" and "new" pieces together are exactly the second text. */
export function diff(before: string, after: string): Piece[] {
  const a = before.match(/\s*\S+/g) ?? [], b = after.match(/\s*\S+|\s+$/g) ?? [], same = (i: number, j: number) => a[i]!.trim() === b[j]!.trim();
  // most[i][j]: how many words the rest of `a` from i and the rest of `b` from j have in common, in the same order
  const most = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) most[i]![j] = same(i, j) ? most[i + 1]![j + 1]! + 1 : Math.max(most[i + 1]![j]!, most[i]![j + 1]!);
  const pieces: Piece[] = [];
  const add = (kind: Piece["kind"], text: string) => { const last = pieces.at(-1); if (last?.kind === kind) last.text += text; else pieces.push({ kind, text }); };
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && same(i, j)) { add("same", b[j]!); i++; j++; }
    else if (i < a.length && (j === b.length || most[i + 1]![j]! >= most[i]![j + 1]!)) add("old", a[i++]!);
    else add("new", b[j++]!);
  }
  return pieces;
}
