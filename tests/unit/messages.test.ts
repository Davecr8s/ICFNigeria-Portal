import { describe, expect, it } from 'vitest';
import { queueNames, queues } from '@/platform/jobs/queues';
import { JobError, safeFailure } from '@/platform/jobs/run';
import { messageKind, messageKinds, type MessageKindName } from '@/platform/messages/kinds';
import { renderMessage } from '@/platform/messages/render';

const names = Object.keys(messageKinds) as MessageKindName[];
const link = 'https://portal.example.test/x?a=1&b="2"';

describe('every message', () => {
  it.each(names)('%s has a neutral subject and no blanks to fill', (name) => {
    const kind = messageKind(name);
    expect(kind.subject.length).toBeLessThan(60);
    expect(kind.subject).not.toMatch(
      /payment|owe|debt|suspend|declin|refus|reject|virus|fail|reset|role|\d|@|[{$]/i,
    );
    expect(kind.stream).toBe('transactional'); // Nothing optional exists until ICF Nigeria decides.
    expect(kind.byEmail || kind.inPortal).toBe(true);
  });

  it.each(names)('%s reads well as a page and as plain text', (name) => {
    const kind = messageKind(name);
    const { subject, html, text } = renderMessage(kind, kind.action ? link : null);
    expect(subject).toBe(kind.subject);
    expect(html).toContain('<html lang="en">');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).not.toMatch(/<img|<script|<link|<form|https?:\/\/(?!portal\.example\.test)/);
    for (const size of html.matchAll(/font-size:(\d+)px/g))
      expect(Number(size[1])).toBeGreaterThanOrEqual(14);
    for (const line of kind.paragraphs) expect(text).toContain(line);
    if (kind.action) {
      expect(text).toContain(link);
      expect(html).toContain('href="https://portal.example.test/x?a=1&amp;b=&quot;2&quot;"');
    }
  });
});

describe('jobs', () => {
  it('carry one internal reference and nothing else', () => {
    for (const name of queueNames.filter((queue) => queue !== 'email.send'))
      expect(Object.keys(queues[name].shape), name).toEqual([expect.stringMatching(/Id$/)]);
  });

  it('keep a safe code, never the original error', () => {
    const failure = safeFailure(new Error('550 ada@example.test refused'));
    expect(failure.message).toBe('unexpected');
    expect(failure.stack).toBeUndefined();
    expect(safeFailure(new JobError('not_sent')).message).toBe('not_sent');
  });
});
