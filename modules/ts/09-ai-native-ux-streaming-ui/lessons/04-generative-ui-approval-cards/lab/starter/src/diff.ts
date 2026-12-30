/** A piece of a text: "old" is only in the first one, and "new" only in the second one. */
export type Piece = { kind: "same" | "old" | "new"; text: string };

/** Compares two texts word by word, so that a person sees at once what has changed. All "same" and "new" pieces together are exactly the second text. */
export function diff(before: string, after: string): Piece[] {
  // TODO 2: this says that nothing has changed.
  // - Cut both texts into words. `text.match(/\s*\S+/g) ?? []` keeps the space in front of each word. Compare words with trim().
  //   Spaces at the very end of `after` are a piece too: /\s*\S+|\s+$/g
  // - Fill a table from the end to the start: most[i][j] is how many words the rest of `before` from i, and the rest of `after` from j, have in
  //   common, in the same order. The same word: 1 + most[i + 1][j + 1]. Another word: the larger one of most[i + 1][j] and most[i][j + 1].
  // - Then walk from the start. The same word is "same" (take it from `after`). If not, go where the larger number is: i + 1 means that the word of
  //   `before` is "old", and j + 1 means that the word of `after` is "new". If both are equal, take "old" first.
  // - Put neighbours of the same kind into one piece.
  return after ? [{ kind: "same", text: after }] : [];
}
