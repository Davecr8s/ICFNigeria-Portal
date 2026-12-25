import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Message } from '@/ui/shell';

/** Inside the frame of the portal, which has the menu and the main region already. */
export default function NotFound() {
  return (
    <Message title="Page not found">
      <p>The address may be wrong, or the page may have moved.</p>
      <Link href="/go" className={buttonClass()}>
        Go to your start page
      </Link>
    </Message>
  );
}
