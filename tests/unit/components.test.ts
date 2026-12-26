import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PortalError from '@/app/(portal)/error';
import { FigureCard } from '@/ui/figure-card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type QueueState } from '@/ui/queue-state';
import { Skeleton } from '@/ui/skeleton';
import { Button } from '@/ui/button';
import { Pages } from '@/ui/pages';
import { Table } from '@/ui/table';
import { refused } from '@/app/refused';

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

describe('a list', () => {
  const table = (rows: number, limit?: number) =>
    html(
      createElement(Table<number>, {
        caption: 'Things',
        columns: [{ header: 'Number', cell: (row) => row }],
        rows: Array.from({ length: rows }, (_, i) => i),
        rowKey: String,
        empty: 'None',
        limit,
      }),
    );

  it('that stops at a limit says so, and only then', () => {
    expect(table(3, 3)).toContain('Only 3 are shown here.');
    expect(table(2, 3)).not.toContain('are shown here');
    expect(table(3)).not.toContain('are shown here');
  });

  it('has steps that never leave its pages', () => {
    const steps = (page: number, pages: number) =>
      html(createElement(Pages, { label: 'Pages', page, pages, href: (to) => `/list?page=${to}` }));
    expect(steps(1, 1)).toBe('');
    expect(steps(1, 3)).toContain('href="/list?page=2"');
    expect(steps(1, 3)).not.toContain('Previous');
    expect(steps(3, 3)).not.toContain('Next');
    // An address beyond the end leads back to the last page.
    expect(steps(99, 3)).toContain('href="/list?page=3"');
  });
});

describe('a form', () => {
  it('keeps a busy button in place, where a disabled one would lose the keyboard', () => {
    const busy = html(createElement(Button, { busy: true, type: 'submit' }, 'Please wait…'));
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).not.toMatch(/ disabled=/);
    expect(html(createElement(Button, {}, 'Save'))).not.toContain('aria-disabled=');
  });

  it('names a field only when the refusal is about one', () => {
    expect(refused('Too much', 'too_much')).toEqual({ error: 'Too much', field: 'amount' });
    expect(refused('No', 'not_allowed').field).toBeUndefined();
  });
});

describe('a figure', () => {
  const about = [{ label: 'Meaning', value: 'What it counts' }];
  const render = (more: object) =>
    html(createElement(FigureCard, { label: 'Open things', href: '/list', about, ...more }));

  it('says that it failed, and never shows a zero instead', () => {
    const failed = render({});
    expect(failed).toContain('could not be read');
    expect(failed).not.toContain('data-figure');
    // The way to the list and the meaning stay.
    expect(failed).toContain('href="/list"');
    expect(failed).toContain('What it counts');
  });

  it('shows a real zero as a zero', () => {
    const none = render({ value: '0' });
    expect(none).toMatch(/data-figure="Open things"[^>]*>0</);
    expect(none).not.toContain('could not be read');
    expect(render({ facts: [{ label: 'Owed', value: 'None' }] })).not.toContain(
      'could not be read',
    );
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
