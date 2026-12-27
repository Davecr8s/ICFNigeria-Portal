import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Message } from '@/ui/shell';
import { WebsiteFrame } from '@/website/frame';

export default function NotFound() {
  return (
    <WebsiteFrame>
      <Message title="Page not found">
        <p>The address may be wrong, or the page may have moved.</p>
        <Link href="/" className={buttonClass()}>
          Go to the home page
        </Link>
      </Message>
    </WebsiteFrame>
  );
}
