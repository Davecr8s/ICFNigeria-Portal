import type { Metadata } from 'next';
import { connection } from 'next/server';
import { approvals } from '../legal';
import { LegalPage } from '../legal-page';
import { privacy } from './words';

export const metadata: Metadata = { title: 'Privacy' };

export default async function PrivacyPage() {
  await connection();
  return (
    <LegalPage
      title="Privacy Policy"
      intro="What the ICF Nigeria Membership Portal holds about you, why, who can see it, and what you can ask for."
      sections={privacy}
      approval={approvals.privacy}
    />
  );
}
