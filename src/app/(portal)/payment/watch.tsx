'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/ui/button';
import { checkPaymentAction } from './actions';

const everyMs = 5000;
const times = 24;

/** Asks the server for two minutes, then leaves it to the person. The background worker keeps asking. */
export function Watch({ reference, status }: { reference: string; status: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const ask = useCallback(async () => {
    const now = await checkPaymentAction(reference).catch(() => null);
    if (now && now !== status) router.refresh();
  }, [reference, status, router]);

  useEffect(() => {
    let count = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const next = async () => {
      await ask();
      if (stopped) return;
      if ((count += 1) < times) timer = setTimeout(next, everyMs);
      else setQuiet(true);
    };
    timer = setTimeout(next, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [ask]);

  if (!quiet) return null;
  return (
    <div className="grid justify-items-start gap-3">
      <p>
        This is taking longer than usual. You can close this page: we keep checking, and you will
        find the answer here.
      </p>
      <Button
        variant="secondary"
        disabled={asking}
        onClick={async () => {
          setAsking(true);
          await ask();
          setAsking(false);
        }}
      >
        {asking ? 'Please wait…' : 'Check again'}
      </Button>
    </div>
  );
}
