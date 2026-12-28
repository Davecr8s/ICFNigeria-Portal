import { addPicture } from '@/modules/website';
import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { kindRules } from '@/platform/files/kinds';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };
const refuse = (error: string, status: number) => Response.json({ error }, { status, headers });
const statuses = {
  not_allowed: 403,
  unavailable: 503,
  empty: 400,
  too_large: 413,
  wrong_type: 415,
  too_many: 429,
  invalid_input: 400,
} as const;
/** Room for the form around the file. */
const overhead = 16 * 1024;

/** Takes one picture for the website into quarantine, with its description. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return refuse('refused', 403);
  const actor = await getActor();
  if (!actor) return refuse('signed_out', 401);
  // Checked before anything is read, so an enormous request cannot fill the memory.
  const length = Number(request.headers.get('content-length'));
  if (!length) return refuse('length_required', 411);
  if (length > kindRules.website_picture.maxBytes + overhead) return refuse('too_large', 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !(file instanceof File)) return refuse('wrong_type', 400);
  const result = await addPicture(getDatabase(), actor, {
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
    description: form.get('description'),
    agreed: form.get('agreed'),
  });
  if ('id' in result) return Response.json(result, { status: 201, headers });
  if (result.problem === 'not_allowed') await auditRefusal(actor, 'file', 'upload:website_picture');
  return refuse(result.problem, statuses[result.problem]);
}
