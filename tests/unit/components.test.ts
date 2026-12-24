import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PortalError from '@/app/(portal)/error';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type QueueState } from '@/ui/queue-state';
import { Skeleton } from '@/ui/skeleton';

const html = (node: ReactNode) => renderToStaticMarkup(node);
const statuses = ['New', 'Reviewed'];

describe('page states', () => {
  it('are distinct, and only a failure interrupts', () => {
    const kinds = ['empty', 'pending', 'notOpen', 'error'] as const;
    const output = kinds.map((kind) => html(createElement(PageState, { kind, title: 'T' })));
    expect(new Set(output).size).toBe(kinds.length);
    expect(output.map((text) => text.includes('role="alert"'))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(html(createElement(Skeleton, { label: 'Loading' }))).toContain('role="status"');
  });

  it('show an error reference but never the error message', () => {
    const error = Object.assign(new Error('select secret from table'), { digest: 'ref-1' });
    const output = html(createElement(PortalError, { error, retry: vi.fn() }));
    expect(output).toContain('ref-1');
    expect(output).not.toContain('secret');
  });
});

describe('queue address', () => {
  it('falls back safely when it is malformed', () => {
    const first = { q: '', status: '', page: 1 };
    expect(readQueueState({}, statuses)).toEqual(first);
    for (const page of ['0', '-1', '1.5', 'x', '9999999', ['1', '2']])
      expect(readQueueState({ page }, statuses).page).toBe(1);
    expect(readQueueState({ status: "New' or 1=1" }, statuses).status).toBe('');
    expect(readQueueState({ q: 'a'.repeat(101), item: '' }, statuses)).toEqual(first);
  });

  it('keeps the filter between pages and resets the page when the filter changes', () => {
    const state: QueueState = { q: 'ada & co', status: 'New', page: 3, item: 'x' };
    expect(queueHref('/q', state, { page: 4, item: undefined })).toBe(
      '/q?q=ada+%26+co&status=New&page=4',
    );
    expect(queueHref('/q', state, { status: '' })).toBe('/q?q=ada+%26+co');
  });
});

describe('queue', () => {
  const render = (state: QueueState, rows: string[], total: number) =>
    html(
      createElement(Queue<string>, {
        path: '/q',
        title: 'Applications',
        state,
        statuses,
        rows,
        total,
        pageSize: 2,
        rowKey: (row) => row,
        rowName: (row) => row,
        columns: [],
        nothingYet: 'No applications yet',
      }),
    );

  it('tells an empty queue from a search without matches', () => {
    expect(render({ q: '', status: '', page: 1 }, [], 0)).toContain('No applications yet');
    const noMatch = render({ q: 'zzz', status: '', page: 1 }, [], 0);
    expect(noMatch).toContain('No matches');
    expect(noMatch).toContain('Clear search');
  });

  it('offers only the pages that exist', () => {
    const first = render({ q: '', status: '', page: 1 }, ['a', 'b'], 3);
    expect(first).toContain('Page 1 of 2');
    expect(first).toContain('Next');
    expect(first).not.toContain('Previous');
    const last = render({ q: '', status: '', page: 2 }, ['c'], 3);
    expect(last).toContain('Previous');
    expect(last).not.toContain('>Next<');
  });
});
