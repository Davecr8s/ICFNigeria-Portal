'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Looks for the result of a file check every few seconds, for up to a minute. */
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
