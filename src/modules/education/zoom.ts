import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { getEnv, type Env } from '@/platform/config/env';

export type SessionKind = 'meeting' | 'webinar';
export type SessionDetails = { kind: SessionKind; title: string; startsAt: Date; endsAt: Date };

/**
 * - refused: Zoom answered and did nothing. A person has to look.
 * - unavailable: no clear answer. It may have happened, so look for it before asking again.
 */
export class ZoomError extends Error {
  constructor(readonly code: 'refused' | 'unavailable') {
    super(code);
  }
}

/**
 * What the portal needs from Zoom. No answer holds a passcode, a link of the host or a personal joining link, so none
 * can be stored or logged. Which of these a real account supports is not known yet (D13). See docs/zoom.md.
 */
export interface ZoomGateway {
  /** `reference` is the event of the portal, to find a session again after a lost answer. */
  findSession(reference: string): Promise<string | null>;
  createSession(reference: string, details: SessionDetails): Promise<string>;
  updateSession(sessionId: string, details: SessionDetails): Promise<void>;
  cancelSession(sessionId: string): Promise<void>;
  /** Only a registration that still counts. */
  findRegistrant(sessionId: string, email: string): Promise<string | null>;
  register(sessionId: string, person: { name: string; email: string }): Promise<string>;
  cancelRegistrant(sessionId: string, registrantId: string): Promise<void>;
}

export const practiceAnswers = ['works', 'unavailable', 'refused', 'lost'] as const;
export type PracticeAnswer = (typeof practiceAnswers)[number];
type Session = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  kind: SessionKind;
  cancelled: boolean;
  registrants: { id: string; email: string; cancelled: boolean }[];
};

const safeName = z.string().regex(/^[0-9a-f-]{8,40}$/);

/**
 * A pretend Zoom for development and tests. It keeps small files of its own, apart from the database, and never calls
 * anyone. The answer it gives next can be chosen, to practise what happens when Zoom fails.
 */
export class PracticeZoom implements ZoomGateway {
  constructor(private readonly root: string) {}

  private async read<T>(name: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(path.join(this.root, `${name}.json`), 'utf8')) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }
  private async write(name: string, value: unknown) {
    await mkdir(this.root, { recursive: true });
    const partial = path.join(this.root, `${name}.${randomUUID()}.part`);
    await writeFile(partial, JSON.stringify(value));
    await rename(partial, path.join(this.root, `${name}.json`));
  }

  async answer(): Promise<PracticeAnswer> {
    const kept = await this.read<{ answer: PracticeAnswer }>('answer');
    return kept?.answer ?? 'works';
  }
  setAnswer = (answer: PracticeAnswer) => this.write('answer', { answer });

  /** Runs one request the way the chosen answer says. "Lost" does the work and then does not say so. */
  private async run<T>(work: () => Promise<T>): Promise<T> {
    const answer = await this.answer();
    if (answer === 'refused' || answer === 'unavailable') throw new ZoomError(answer);
    const result = await work();
    if (answer === 'lost') throw new ZoomError('unavailable');
    return result;
  }
  /** Looking something up fails only while Zoom cannot be reached. */
  private async look() {
    if ((await this.answer()) === 'unavailable') throw new ZoomError('unavailable');
  }

  private async session(sessionId: string): Promise<[string, Session]> {
    const reference = await this.read<{ reference: string }>(`id-${safeName.parse(sessionId)}`);
    const found = reference && (await this.read<Session>(`session-${reference.reference}`));
    if (!found) throw new ZoomError('refused');
    return [reference.reference, found];
  }
  private async change(sessionId: string, work: (session: Session) => void) {
    const [reference, found] = await this.session(sessionId);
    work(found);
    await this.write(`session-${reference}`, found);
  }

  async findSession(reference: string) {
    await this.look();
    return (await this.read<Session>(`session-${safeName.parse(reference)}`))?.id ?? null;
  }
  createSession(reference: string, { kind, title, startsAt, endsAt }: SessionDetails) {
    return this.run(async () => {
      const id = String(80_000_000_000 + Math.floor(Math.random() * 9_999_999_999));
      const times = { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
      const session: Session = { id, kind, title, ...times, cancelled: false, registrants: [] };
      await this.write(`id-${id}`, { reference: safeName.parse(reference) });
      await this.write(`session-${reference}`, session);
      return id;
    });
  }
  updateSession(sessionId: string, { title, startsAt, endsAt }: SessionDetails) {
    return this.run(() =>
      this.change(sessionId, (session) =>
        Object.assign(session, {
          title,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        }),
      ),
    );
  }
  cancelSession(sessionId: string) {
    return this.run(() => this.change(sessionId, (session) => void (session.cancelled = true)));
  }
  async findRegistrant(sessionId: string, email: string) {
    await this.look();
    const [, { registrants }] = await this.session(sessionId);
    const same = email.toLowerCase();
    return registrants.find((one) => !one.cancelled && one.email === same)?.id ?? null;
  }
  /** Like a careless provider: asking twice registers twice. The portal must not rely on Zoom to notice. */
  register(sessionId: string, { email }: { name: string; email: string }) {
    return this.run(async () => {
      const id = randomUUID().slice(0, 18);
      await this.change(sessionId, (session) =>
        session.registrants.push({ id, email: email.toLowerCase(), cancelled: false }),
      );
      return id;
    });
  }
  cancelRegistrant(sessionId: string, registrantId: string) {
    return this.run(() =>
      this.change(sessionId, (session) => {
        for (const one of session.registrants) if (one.id === registrantId) one.cancelled = true;
      }),
    );
  }
  /** For the tests: what this pretend Zoom believes. */
  inspect = async (sessionId: string) => (await this.session(sessionId))[1];
}

type Settings = Pick<Env, 'ZOOM_MODE' | 'APP_ENV'>;
/** Only the pretend Zoom exists. Staging and production refuse it. */
export const zoomReady = (env: Settings = getEnv()) => env.ZOOM_MODE === 'mock';
export function createPracticeZoom(
  env: Settings = getEnv(),
  root = path.join('.data', env.APP_ENV === 'test' ? 'test/zoom' : 'zoom'),
): PracticeZoom {
  if (!zoomReady(env)) throw new Error('Zoom is switched off');
  return new PracticeZoom(root);
}
export const createZoom = (env?: Settings): ZoomGateway => createPracticeZoom(env);
