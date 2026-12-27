import type { Metadata } from 'next';
import { connection } from 'next/server';
import { approvals } from '../legal';
import { LegalPage } from '../legal-page';
import { terms } from './words';

export const metadata: Metadata = { title: 'Terms & Conditions' };

export default async function TermsPage() {
  await connection();
  return (
    <LegalPage
      title="Terms & Conditions"
      intro="The rules for using the ICF Nigeria Membership Portal, and what you and ICF Nigeria can expect of each other."
      sections={terms}
      approval={approvals.terms}
    />
  );
}
