import Link from 'next/link';
import { Icon } from '@/ui/icons';

export function BackToSignIn() {
  return (
    <Link
      href="/sign-in"
      className="text-indigo inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
    >
      <Icon name="left" className="size-4" />
      Back to Sign In
    </Link>
  );
}
