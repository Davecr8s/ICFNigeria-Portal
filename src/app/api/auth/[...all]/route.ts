import { getAuth } from '@/platform/auth/auth';
import { isOpenAuthEndpoint } from '@/platform/auth/endpoints';

const handle = (request: Request) =>
  isOpenAuthEndpoint(request.url)
    ? getAuth().handler(request)
    : new Response('Not found', { status: 404 });

export { handle as GET, handle as POST };
