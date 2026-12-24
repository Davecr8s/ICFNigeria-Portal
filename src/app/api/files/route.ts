import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { fileKinds, largestFile, type FileKind } from '@/platform/files/kinds';
import { receiveUpload, type UploadProblem } from '@/platform/files/upload';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };
const refuse = (error: string, status: number) => Response.json({ error }, { status, headers });

const statuses: Record<UploadProblem, number> = {
  not_allowed: 403,
  unavailable: 503,
  empty: 400,
  too_large: 413,
  wrong_type: 415,
  too_many: 429,
};
/** Room for the form around the file. */
const overhead = 16 * 1024;

/** Takes one file into quarantine. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return refuse('refused', 403);
  const actor = await getActor();
  if (!actor) return refuse('signed_out', 401);
  // Checked before anything is read, so an enormous request cannot fill the memory.
  const length = Number(request.headers.get('content-length'));
  if (!length) return refuse('length_required', 411);
  if (length > largestFile + overhead) return refuse('too_large', 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const kind = form?.get('kind') as FileKind;
  if (!(file instanceof File) || !fileKinds.includes(kind)) return refuse('wrong_type', 400);

  const result = await receiveUpload(getDatabase(), actor, {
    kind,
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  if (result.ok) return Response.json({ id: result.fileId }, { status: 201, headers });
  if (result.problem === 'not_allowed') await auditRefusal(actor, 'file', `upload:${kind}`);
  return refuse(result.problem, statuses[result.problem]);
}
