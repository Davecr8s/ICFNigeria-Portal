import type { Metadata } from 'next';
import { accessTo, labelOf, menuFor } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import { WebsiteFrame } from '@/website/frame';
import { SessionWatch } from '../../session-watch';
import { SignOutButton } from '../../sign-out-button';

export const metadata: Metadata = { title: labelOf('/admin/dashboard') };

const about: Partial<Record<string, string>> = {
  '/staff': 'What waits for your decision',
  '/staff/events': 'Standing in while the Membership Director is away',
  '/staff/access': 'Roles and resets for the President and the Secretary',
  '/staff/handovers': 'When somebody leaves an office',
  '/staff/support': 'Asking to read a few facts of one member record',
  '/staff/audit': 'Sign-ins, sessions and refused access',
  '/staff/jobs': 'Work that the portal does by itself, and what failed',
};
const website = [
  { label: 'Homepage', href: '/', text: 'The slides, news and partners' },
  { label: 'News & Articles', href: '/news-and-articles', text: 'Every article and photograph' },
  { label: 'Shop', href: '/shop', text: 'The publications and their prices' },
  { label: 'Contact Us', href: '/contact', text: 'The form, the address and the map' },
];

function Tiles({ items }: { items: { label: string; href: string; text?: string }[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ label, href, text }) => (
        <li key={href}>
          <a
            href={href}
            className="group border-line rounded-panel hover:border-indigo grid h-full content-start gap-1 border bg-white p-5 transition-colors"
          >
            <span className="text-indigo font-semibold underline-offset-4 group-hover:underline">
              {label}
            </span>
            {text && <span className="text-muted">{text}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The first page for the super admin. It leads only to what works today. */
export default async function AdminDashboardPage() {
  const actor = await requirePermission(...accessTo('/admin/dashboard'));
  return (
    <WebsiteFrame
      admin={{ signOut: <SignOutButton label="Sign Out" to="/admin" /> }}
      footer="small"
    >
      <SessionWatch />
      <div className="grid gap-10">
        <div className="grid gap-3">
          <h1 className="text-title">{labelOf('/admin/dashboard')}</h1>
          <p className="max-w-prose">
            Everything on this page works today. Editing the pages of the website, and the lists of
            members, enquiries and orders, are not built yet.
          </p>
        </div>
        <section aria-labelledby="your-tools" className="grid gap-4">
          <h2 id="your-tools" className="text-heading">
            Your tools
          </h2>
          <Tiles items={menuFor(actor).map((item) => ({ ...item, text: about[item.href] }))} />
        </section>
        <section aria-labelledby="the-website" className="grid gap-4">
          <h2 id="the-website" className="text-heading">
            See the website
          </h2>
          <Tiles items={website} />
        </section>
      </div>
    </WebsiteFrame>
  );
}
