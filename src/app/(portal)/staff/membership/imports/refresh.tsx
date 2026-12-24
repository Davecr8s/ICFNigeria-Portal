'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Loads the page again every few seconds while a background check is running. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
