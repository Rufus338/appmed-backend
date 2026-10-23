import type OpenAI from 'openai';

export interface ChatCompletionResult {
  content: string;
  finishReason?: string;
}

/** Crée un signal annulable (client + timeout) et son nettoyage. */
export function createCallSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const abort = () => {
    try {
      controller.abort();
    } catch {
      /* déjà annulé */
    }
  };

  if (externalSignal) {
    if (externalSignal.aborted) abort();
    else externalSignal.addEventListener('abort', abort, { once: true });
  }

  const timer = setTimeout(abort, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abort);
    },
  };
}

/** Appel non-streaming avec annulation et timeout réels. */
export async function callChatCompletion(
  client: OpenAI,
  requestBody: Record<string, unknown>,
  messages: unknown[],
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<ChatCompletionResult> {
  const { signal, cleanup } = createCallSignal(externalSignal, timeoutMs);
  try {
    const completion: any = await client.chat.completions.create(
      { ...(requestBody as any), messages } as any,
      { signal },
    );
    return {
      content: (completion?.choices?.[0]?.message?.content as string) || '',
      finishReason: completion?.choices?.[0]?.finish_reason as
        | string
        | undefined,
    };
  } catch (error) {
    if (signal.aborted && !externalSignal?.aborted) {
      throw new Error(`Timeout IA après ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    cleanup();
  }
}

/**
 * Appel streaming compatible OpenAI. Les fragments sont regroupés (~50 ms)
 * avant d'être transmis à `onDelta`, pour limiter le nombre d'événements SSE
 * sans dégrader la fluidité perçue.
 */
export async function streamChatCompletion(
  client: OpenAI,
  requestBody: Record<string, unknown>,
  messages: unknown[],
  onDelta: (text: string) => void,
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<ChatCompletionResult> {
  const { signal, cleanup } = createCallSignal(externalSignal, timeoutMs);
  let content = '';
  let finishReason: string | undefined;
  let buffer = '';
  let lastFlush = Date.now();

  const flush = (force = false) => {
    if (buffer && (force || Date.now() - lastFlush >= 50)) {
      onDelta(buffer);
      buffer = '';
      lastFlush = Date.now();
    }
  };

  try {
    const stream: any = await client.chat.completions.create(
      { ...(requestBody as any), messages, stream: true } as any,
      { signal },
    );

    for await (const chunk of stream) {
      if (signal.aborted) break;
      const choice = chunk?.choices?.[0];
      const delta = choice?.delta?.content as string | undefined;
      if (delta) {
        content += delta;
        buffer += delta;
        flush();
      }
      if (choice?.finish_reason) {
        finishReason = choice.finish_reason;
      }
    }
    flush(true);
    return { content, finishReason };
  } catch (error) {
    if (signal.aborted && !externalSignal?.aborted) {
      throw new Error(`Timeout IA après ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    cleanup();
  }
}
