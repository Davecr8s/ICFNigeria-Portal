import type { Metadata } from 'next';
import { WebsiteFrame } from '@/website/frame';
import { FormBesidePhoto } from '../form-beside-photo';
import { EmailLinkForm } from './email-link-form';

export const metadata: Metadata = { title: 'Forgotten password' };

export default function ForgotPasswordPage() {
  return (
    <WebsiteFrame edgeToEdge footer="small">
      <FormBesidePhoto photo="coaching" words="Stay connected.">
        <h1 className="text-title">Forgotten your password?</h1>
        <p>Enter your email and we will send you a link to choose a new one.</p>
        <EmailLinkForm kind="password" onInk />
      </FormBesidePhoto>
    </WebsiteFrame>
  );
}
