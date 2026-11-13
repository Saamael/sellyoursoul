// NDJSON responder: one JSON object per line, flushed as events are emitted.

import { errorBody, type ErrorCode, type ErrorOptions } from './errors.ts';
import { baseHeaders, NDJSON_TYPE } from './respond.ts';

export type Emit = (event: Record<string, unknown>) => void;

export function ndjsonLine(event: unknown): string {
  return JSON.stringify(event) + '\n';
}

/** An error event for a stream that is already open. Same shape as the JSON error body. */
export function errorEvent(code: ErrorCode, opts: ErrorOptions = {}): Record<string, unknown> {
  return { type: 'error', ...errorBody(code, opts) };
}

/**
 * Streams what `run` emits. If `run` throws, the stream ends with a `server_error` event;
 * the thrown message is never sent (it could hold text from a request).
 */
export function ndjsonResponse(run: (emit: Emit) => Promise<void>, extra?: HeadersInit, status = 200): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit: Emit = (event) => {
        if (!closed) controller.enqueue(enc.encode(ndjsonLine(event)));
      };
      try {
        await run(emit);
      } catch {
        emit(errorEvent('server_error'));
      } finally {
        closed = true;
        controller.close();
      }
    },
  });
  const h = baseHeaders(NDJSON_TYPE, extra);
  h.set('X-Accel-Buffering', 'no');
  return new Response(stream, { status, headers: h });
}
