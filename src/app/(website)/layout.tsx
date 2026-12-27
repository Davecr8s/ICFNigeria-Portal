import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WebsiteFrame } from '@/website/frame';

export const metadata: Metadata = {
  title: { default: 'ICF Nigeria', template: '%s | ICF Nigeria' },
};

export default function WebsiteLayout({ children }: { children: ReactNode }) {
  return <WebsiteFrame>{children}</WebsiteFrame>;
}
