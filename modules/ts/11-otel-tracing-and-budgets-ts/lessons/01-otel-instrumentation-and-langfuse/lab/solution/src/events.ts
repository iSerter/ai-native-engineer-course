/**
 * Reads the events of a stream, one after the other. Our page uses it, and so do we when a model streams to us.
 * The network cuts a stream wherever it likes: in the middle of an event, or even of a letter. So we keep the last, unfinished line until the rest is here.
 * Each line with data has one JSON object. OpenAI, Anthropic and Atlas write "data: " in front of it, and Ollama writes nothing.
 */
export async function* eventsIn(stream: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const reader = stream.getReader(), decoder = new TextDecoder();
  let rest = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return; // what is still in `rest` never became a whole line
      const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const data = line.replace(/^data:/, "").trim();
        if (data.startsWith("{")) yield JSON.parse(data);
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** One event, as the page expects it. JSON has no line breaks of its own, so it always fits on one line. */
export const eventOf = (data: object) => `data: ${JSON.stringify(data)}\n\n`;
