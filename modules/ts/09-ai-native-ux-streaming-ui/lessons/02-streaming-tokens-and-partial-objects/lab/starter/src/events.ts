/**
 * Reads the events of a stream, one after the other. Our page uses it, and so do we when a model streams to us.
 * The network cuts a stream wherever it likes: in the middle of an event, or even of a letter. So we keep the last, unfinished line until the rest is here.
 * Each line with data has one JSON object. OpenAI, Anthropic and Atlas write "data: " in front of it, and Ollama writes nothing.
 */
export async function* eventsIn(stream: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  // TODO 1: this takes every piece from the network for one whole event. But the network cuts the stream wherever it likes, and it can also put
  // several events into one piece.
  // - Decode with one TextDecoder for the whole stream, and `{ stream: true }`. Then it keeps half a letter until the other half is here.
  // - Put the new text behind the `rest` from the last piece, and split it into lines. The last line isn't finished yet, so it is the new `rest`.
  // - For each finished line: remove "data:" from the start and trim() it. If it starts with "{", yield the parsed JSON. Other lines are no data.
  // - When the stream ends, forget the `rest`. That event never arrived completely.
  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      yield JSON.parse(new TextDecoder().decode(value).replace(/^data:/, ""));
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** One event, as the page expects it. JSON has no line breaks of its own, so it always fits on one line. */
export const eventOf = (data: object) => `data: ${JSON.stringify(data)}\n\n`;
