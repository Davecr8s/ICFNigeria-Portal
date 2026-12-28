import type { Metadata } from 'next';
import { WebsiteFrame } from '@/website/frame';
import { EmailLinkForm } from './email-link-form';

export const metadata: Metadata = { title: 'Forgotten password' };

export default function ForgotPasswordPage() {
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Forgotten your password?</h1>
        <p>Enter your email and we will send you a link to choose a new one.</p>
        <EmailLinkForm kind="password" />
      </div>
    </WebsiteFrame>
  );
}
