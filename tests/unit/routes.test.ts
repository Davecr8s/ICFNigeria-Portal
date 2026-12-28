import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accessTo,
  homeFor,
  menuFor,
  openRoutes,
  protectedRoutes,
  staffWorkspaces,
} from '@/app/routes';
import { decide } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';

const requirePermission = vi.hoisted(() => vi.fn());
vi.mock('@/platform/auth/access', () => ({
  requirePermission,
  requireActor: requirePermission,
  requireConfirmation: vi.fn(),
  getActor: vi.fn(),
}));
vi.mock('@/platform/auth/account', () => ({}));
vi.mock('@/platform/auth/own-account', () => ({ getOwnAccount: vi.fn() }));

const actor = (...held: Role[]) => actorWith(held);
const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => /(^|\/)(page\.tsx|route\.ts)$/.test(file));
const address = (file: string) =>
  `/${file.replace(/\/?(page\.tsx|route\.ts)$/, '')}`.replace(/\/\([^)]+\)/g, '') || '/';

describe('route contract', () => {
  beforeEach(() => {
    requirePermission.mockReset();
  });

  it('lists every page and endpoint exactly once', () => {
    const listed = [...protectedRoutes.map((route) => route.path), ...openRoutes];
    expect(files.map(address).sort()).toEqual([...listed].sort());
  });

  it.each(protectedRoutes.map((route) => route.path))(
    '%s asks for its own permission before anything else',
    async (path) => {
      requirePermission.mockRejectedValue(new Error('refused'));
      const file = files.find((one) => address(one) === path)!;
      const { default: Page } = await import(/* @vite-ignore */ resolve('src/app', file));
      await expect(Page({})).rejects.toThrow('refused');
      expect(requirePermission.mock.calls).toEqual([accessTo(path)]);
    },
  );

  it('every server action checks access before anything else', async () => {
    const actionFiles = readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter(
      (file) =>
        /\.tsx?$/.test(file) && readFileSync(`src/app/${file}`, 'utf8').startsWith("'use server'"),
    );
    expect(actionFiles.length).toBeGreaterThanOrEqual(2);
    for (const file of actionFiles) {
      const actions = await import(/* @vite-ignore */ resolve('src/app', file));
      for (const [name, action] of Object.entries(actions)) {
        requirePermission.mockReset().mockRejectedValue(new Error('refused'));
        await expect(
          (action as (...args: unknown[]) => unknown)({}, new FormData()),
          name,
        ).rejects.toThrow('refused');
      }
    }
  });
});

describe('menus', () => {
  it('never offer a page the person cannot open, or one that is not ready', () => {
    for (const role of roles) {
      for (const { href } of menuFor(actor(role))) {
        const route = protectedRoutes.find(({ path }) => path === href)!;
        expect(route.inMenu).toBe(true);
        expect(route.anyOf.some((p) => decide(actor(role), p) === 'allowed')).toBe(true);
      }
    }
    expect(menuFor(actor('member')).map(({ href }) => href)).toEqual([
      '/member',
      '/member/profile',
    ]);
    expect(menuFor({ ...actor('finance_director'), mfaVerified: false })).toEqual([]);
  });

  it('offer staff home only when there is a choice to make', () => {
    expect(menuFor(actor('finance_support')).map(({ href }) => href)).toEqual(['/staff/finance']);
    const both = actor('finance_director', 'secretary');
    expect(staffWorkspaces(both).map(({ path }) => path)).toEqual([
      '/staff/finance',
      '/staff/transfers',
      '/staff/events',
      '/staff/minutes',
      '/staff/governance',
      '/staff/notices',
      '/staff/resources',
      '/staff/access',
      '/staff/handovers',
      '/staff/support',
    ]);
    expect(menuFor(both).map(({ href }) => href)).toContain('/staff');
  });
});

it('sends each role to its own area after sign-in', () => {
  const homes = Object.fromEntries(roles.map((role) => [role, homeFor(actor(role))]));
  expect(homes).toEqual({
    applicant: '/application',
    member: '/member',
    membership_director: '/staff',
    membership_support: '/staff',
    finance_director: '/staff',
    finance_support: '/staff',
    education_director: '/staff',
    education_team: '/staff',
    president: '/staff',
    vice_president: '/board',
    board_member: '/board',
    secretary: '/staff',
    it_admin: '/staff',
  });
  expect(homeFor({ ...actor('board_member'), mfaVerified: false })).toBe('/board');
});
