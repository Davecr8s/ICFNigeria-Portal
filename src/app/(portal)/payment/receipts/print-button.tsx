'use client';
import { Button } from '@/ui/button';

/** The browser prints the page, or saves it as a PDF. Nothing is sent anywhere. */
export const PrintButton = () => (
  <Button onClick={() => window.print()}>Print or save as PDF</Button>
);
