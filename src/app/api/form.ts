/** Far more than any form of the portal without a file. */
const largest = 16 * 1024;

/** True when a request is larger than any form, or does not say how large it is. */
export const isTooLarge = (request: Request) =>
  request.headers.has('transfer-encoding') ||
  Number(request.headers.get('content-length') ?? 0) > largest;

/** The fields of a form post. Null when it is damaged or too large, and then nothing of it was read. */
export async function readForm(request: Request): Promise<FormData | null> {
  if (isTooLarge(request)) return null;
  return request.formData().catch(() => null);
}
