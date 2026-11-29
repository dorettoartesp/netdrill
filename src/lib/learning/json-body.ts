/** Signals that the request exceeds the configured body limit. */
export class BodyTooLarge extends Error {}

/** Reads an entire UTF-8 JSON value while enforcing the limit as each chunk arrives. */
export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing JSON body.');

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let length = 0;
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) throw new BodyTooLarge();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
