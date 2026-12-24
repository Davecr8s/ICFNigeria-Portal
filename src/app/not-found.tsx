import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Message, Shell } from '@/ui/shell';

export default function NotFound() {
  return (
    <Shell>
      <Message title="Page not found">
        <p>The address may be wrong, or the page may have moved.</p>
        <Link href="/" className={buttonClass()}>
          Go to the home page
        </Link>
      </Message>
    </Shell>
  );
}
