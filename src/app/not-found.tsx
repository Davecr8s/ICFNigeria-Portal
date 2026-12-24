import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Message } from '@/ui/shell';
import { PageShell } from './page-shell';

export default function NotFound() {
  return (
    <PageShell>
      <Message title="Page not found">
        <p>The address may be wrong, or the page may have moved.</p>
        <Link href="/" className={buttonClass()}>
          Go to the home page
        </Link>
      </Message>
    </PageShell>
  );
}
