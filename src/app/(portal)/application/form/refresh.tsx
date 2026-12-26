'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Looks again every few seconds, for up to a minute: for a file check, or a confirmed payment not recorded yet. */
export function RefreshWhileChecking() {
  const router = useRouter();
  useEffect(() => {
    let left = 20;
    const timer = setInterval(() => {
      if (left-- <= 0) return clearInterval(timer);
      router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
