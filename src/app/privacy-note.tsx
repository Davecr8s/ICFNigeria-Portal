import Link from 'next/link';
import { getEnv } from '@/platform/config/env';
import { Alert } from '@/ui/status';

/** Leads to the approved notice. Until there is one, says so instead of inventing its words. */
export function PrivacyNote({ onInk = false }: { onInk?: boolean }) {
  const { PRIVACY_URL } = getEnv();
  if (!PRIVACY_URL)
    return (
      <Alert tone="warning" title="Privacy notice: placeholder">
        ICF Nigeria has not approved its privacy notice yet. This page is for testing only, so do
        not enter real details.{' '}
        <Link href="/privacy" className="text-indigo underline focus-visible:outline-indigo!">
          Read the draft
        </Link>
      </Alert>
    );
  return (
    <p>
      <a
        href={PRIVACY_URL}
        target="_blank"
        rel="noreferrer"
        className={`${onInk ? 'hover:text-cyan' : 'text-indigo'} inline-block py-1 font-semibold underline`}
      >
        Read the privacy notice (opens in a new tab)
      </a>
    </p>
  );
}
