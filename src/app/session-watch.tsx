'use client';
import { useEffect, useRef, useState } from 'react';
import type { SessionTime } from '@/platform/auth/session-time';
import { idleMinutes, longestSessionHours, warningSeconds } from '@/platform/auth/session-rules';
import { authClient } from '@/platform/auth/client';
import { Button } from '@/ui/button';
import { AlertDialog } from '@/ui/dialog';

const sendEvery = 60_000;
const syncEvery = 5_000;

async function leaveNow() {
  await authClient.signOut().catch(() => undefined);
  window.location.replace('/sign-in');
}
const leave = () => window.location.replace('/sign-in?ended=1');
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Warns before an unused session ends. The server decides when it ends; this only shows it.
 * Typing, clicking and touching count as activity, so a long form does not run out of time.
 */
export function SessionWatch() {
  const [left, setLeft] = useState<number>();
  const [canExtend, setCanExtend] = useState(true);
  const extend = useRef<() => void>(undefined);
  const dismiss = useRef<() => void>(undefined);

  useEffect(() => {
    let stopped = false;
    let warning = false;
    let dismissed = false;
    let busy = false;
    let deadline = Infinity;
    let lastActive = Date.now();
    let lastSent = 0;
    let lastSync = 0;

    async function sync(active: boolean) {
      if (busy) return;
      busy = true;
      const started = (lastSync = Date.now());
      if (active) lastSent = started;
      try {
        const response = await fetch('/api/session', { method: active ? 'POST' : 'GET' });
        if (stopped) return;
        if (response.status === 401) {
          // Signing out also ends the session, so give that page change a moment to happen.
          setTimeout(() => !stopped && leave(), deadline <= Date.now() ? 0 : 3000);
          return;
        }
        if (!response.ok) return;
        const time = (await response.json()) as SessionTime;
        deadline = started + time.secondsLeft * 1000;
        setCanExtend(time.canExtend);
        if (time.secondsLeft <= warningSeconds) {
          warning = true;
        } else {
          warning = false;
          dismissed = false;
        }
        setLeft(warning && !dismissed ? time.secondsLeft : undefined);
      } catch {
        // Offline for a moment. The next check tries again, and the server still ends the session.
      } finally {
        busy = false;
      }
    }

    function tick() {
      const now = Date.now();
      const seconds = Math.ceil((deadline - now) / 1000);
      if (seconds <= -syncEvery / 1000) return leave();
      if (warning && !dismissed) setLeft(Math.max(seconds, 0));
      const recent = lastActive > lastSent && now - lastActive < 2 * sendEvery;
      if (!warning && recent && now - lastSent > sendEvery) return void sync(true);
      if (seconds > warningSeconds || now - lastSync < (seconds <= 0 ? 1000 : syncEvery)) return;
      // Another tab may have been used, so ask the server before warning.
      void sync(false);
    }

    function active() {
      // Sent by the next tick, at most once a minute. Once the warning shows, the person answers it.
      if (!warning) lastActive = Date.now();
    }

    extend.current = () => void sync(true);
    dismiss.current = () => {
      dismissed = true;
      setLeft(undefined);
    };
    void sync(true);
    const timer = setInterval(tick, 1000);
    const events = ['pointerdown', 'keydown', 'input'] as const;
    for (const name of events) document.addEventListener(name, active, { passive: true });
    document.addEventListener('visibilitychange', tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const name of events) document.removeEventListener(name, active);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  if (left === undefined) return null;
  const answer = () => (canExtend ? extend : dismiss).current?.();
  return (
    <AlertDialog
      title="Your session is about to time out"
      onCancel={answer}
      actions={
        <>
          <Button onClick={answer}>{canExtend ? 'Stay signed in' : 'I understand'}</Button>
          <Button variant="secondary" onClick={leaveNow}>
            Sign out now
          </Button>
        </>
      }
    >
      <p>
        {canExtend
          ? `You have not used the portal for a while. To protect your account, we sign people out after ${idleMinutes} minutes without activity.`
          : `You signed in ${longestSessionHours} hours ago, which is the longest a session can last. Save your work now, then sign in again.`}
      </p>
      <p className="mt-4">
        Time left:{' '}
        <strong role="timer" className="text-ink text-heading tabular-nums">
          {clock(left)}
        </strong>
      </p>
      <p role="status" className="sr-only">
        {left <= 30 && 'Less than 30 seconds left.'}
      </p>
    </AlertDialog>
  );
}
