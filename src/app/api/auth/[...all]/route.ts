import { getAuth } from '@/platform/auth/auth';
import { isOpenAuthEndpoint } from '@/platform/auth/endpoints';
import { isTooLarge } from '../../form';

/** Anyone can call these, so an enormous request is refused before it is read. */
function handle(request: Request) {
  if (!isOpenAuthEndpoint(request.url)) return new Response('Not found', { status: 404 });
  if (isTooLarge(request)) return new Response('Too large', { status: 413 });
  return getAuth().handler(request);
}

export { handle as GET, handle as POST };
