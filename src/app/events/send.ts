/** Asks the server about a place without an account. Returns what went wrong, in words. */
export async function sendAboutEvent(body: object): Promise<string | undefined> {
  const response = await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  const answer = (await response.json().catch(() => ({}))) as { problem?: string };
  return answer.problem ?? 'This is unavailable right now. Try again shortly.';
}
