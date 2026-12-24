import Link from 'next/link';
import type { ProfileTask } from '@/modules/identity';
import { Card } from '@/ui/card';
import { Chip } from '@/ui/status';

/** What is still missing from a profile. Nothing waits for these. */
export function ProfileTasks({ tasks }: { tasks: ProfileTask[] }) {
  if (!tasks.length) return null;
  return (
    <Card title="Complete your profile" status={<Chip tone="info">Optional</Chip>}>
      <p className="mb-2 max-w-prose">
        These are missing. Add what you like: none of them is required, and your membership does not
        depend on them.
      </p>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {tasks.map(({ field, label }) => (
          <li key={field}>
            <Link
              href={`/member/profile#${field}`}
              className="text-indigo inline-block py-1.5 font-semibold underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
