import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WebsiteFrame } from '@/website/frame';

export const metadata: Metadata = {
  title: { default: 'ICF Nigeria', template: '%s | ICF Nigeria' },
};

/** The cart: like every page of the website, with the small footer of pages that have one task. */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return <WebsiteFrame footer="small">{children}</WebsiteFrame>;
}
