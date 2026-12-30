/**
 * Makes a streaming response in the NDJSON format: one JSON object on each line.
 * The handler sends events with `send`. If the client closes the connection,
 * `send` does nothing and the handler keeps running to the end. A handler that only
 * reads can use `signal` to stop early.
 * If the handler throws, the stream sends one `{ type: 'error' }` event and then closes.
 */
export function streamNdjson<TEvent extends { type: string }>(
  handler: (send: (event: TEvent) => void, signal: AbortSignal) => Promise<void>,
  options?: { onError?: (error: unknown) => void },
): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const cancelled = new AbortController();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: TEvent | { type: 'error'; message: string }) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        await handler(send, cancelled.signal);
      } catch (error) {
        // A handler that stops because the client left is not an error.
        if (error !== cancelled.signal.reason) options?.onError?.(error);
        send({ type: 'error', message: 'The import failed. Try again.' });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
      cancelled.abort();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
