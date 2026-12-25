export interface MessageKind {
  /** Optional messages go only to people who agreed, and none exist yet. */
  stream: 'transactional' | 'optional';
  /** Also, or only, shown on the person's Messages page. */
  inPortal: boolean;
  byEmail: boolean;
  /** Not sent if it has waited longer than this, because it would only confuse. */
  staleAfterHours?: number;
  /** Asked again just before sending. The worker supplies the check, and without one nothing is sent. */
  onlyIfNeeded?: true;
  /** Neutral: a subject can be read on a locked phone or by someone else. */
  subject: string;
  heading: string;
  paragraphs: readonly string[];
  /** The link is made when the message is sent, and is never stored with it. */
  action?: { label: string; link: 'password' | 'confirm_email' | 'change_email' | 'sign_in' };
  /** For a change of address: which of the two gets it. Otherwise the person's current one. */
  sentTo?: 'new_address' | 'old_address';
  /** How long a one-time link works, in hours. */
  linkHours?: number;
}

const ignore = 'If you did not ask for this, you can ignore this email.';
const unexpected = 'If you did not expect this, please ignore it and tell ICF Nigeria.';

/**
 * Every message the portal can send. Nothing personal is written here or in a subject: the person signs
 * in to see details. Messages never carry an attachment.
 */
export const messageKinds = {
  'auth.password_reset': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    staleAfterHours: 24,
    subject: 'Your ICF Nigeria Portal password',
    heading: 'Choose a new password',
    paragraphs: ['Use this link within one hour to choose a new password.', ignore],
    action: { label: 'Choose a new password', link: 'password' },
    linkHours: 1,
  },
  'auth.email_confirm': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    staleAfterHours: 24,
    subject: 'Confirm your email address',
    heading: 'Confirm your email address',
    paragraphs: ['Use this link within one hour to confirm that this address is yours.', ignore],
    action: { label: 'Confirm this address', link: 'confirm_email' },
    linkHours: 1,
  },
  'join.start': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    staleAfterHours: 24,
    subject: 'Start your ICF Nigeria application',
    heading: 'Start your application',
    paragraphs: [
      'Use this link within 24 hours to choose a password. Then sign in to fill in your application.',
      'You can stop and come back at any time.',
      ignore,
    ],
    action: { label: 'Choose a password', link: 'password' },
    linkHours: 24,
  },
  'join.account_exists': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    staleAfterHours: 24,
    subject: 'Your ICF Nigeria Portal account',
    heading: 'You already have an account',
    paragraphs: [
      'Someone asked to start an application with this address, which already has an account. Sign in to continue.',
      'If you do not know your password, use "Forgotten your password?" on the sign-in page.',
      ignore,
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'application.received': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your application to ICF Nigeria',
    heading: 'We have received your application',
    paragraphs: ['It is now waiting for review. Sign in to see your reference and its progress.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'application.waiting': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'A new application is waiting',
    heading: 'A new application is waiting',
    paragraphs: ['Sign in to the Membership workspace to see it.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'application.waiting_notice': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A new application is waiting',
    heading: 'A new application is waiting in the Membership workspace',
    paragraphs: ['Open the Membership workspace to see it.'],
  },
  'application.information_requested': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your application to ICF Nigeria',
    heading: 'Membership needs more information',
    paragraphs: ['Sign in to see what is needed and to reply.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  // The same words for every decision: details are shown only after signing in.
  'application.decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your application to ICF Nigeria',
    heading: 'There is a decision on your application',
    paragraphs: ['Sign in to see it.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'application.replied': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'An applicant has replied',
    heading: 'An applicant has replied',
    paragraphs: ['Sign in to the Membership workspace to see the reply.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'application.replied_notice': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'An applicant has replied',
    heading: 'An applicant has replied to a request for information',
    paragraphs: ['Open the Membership workspace to see the reply.'],
  },
  'import.checked': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'An import is ready for review',
    heading: 'An import has been checked and is ready for review',
    paragraphs: [
      'Open Imports in Membership, or Records from before the portal in Finance, to see it.',
    ],
  },
  'member.invited': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'Your ICF Nigeria membership record',
    heading: 'Open your membership record',
    paragraphs: [
      'Use this link within 72 hours to choose a password. Then sign in and confirm that the record is yours.',
      'If the link has expired, use "Forgotten your password?" on the sign-in page.',
      unexpected,
    ],
    action: { label: 'Choose a password', link: 'password' },
    linkHours: 72,
  },
  'member.offered': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria membership record',
    heading: 'A membership record is waiting for you',
    paragraphs: ['Sign in to confirm that the record is yours.', unexpected],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'member.request_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A change is waiting for your decision',
    heading: 'A change to a member record is waiting for your decision',
    paragraphs: ['Open Members in the Membership workspace, or Membership status, to see it.'],
  },
  'member.request_decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your request to ICF Nigeria',
    heading: 'There is a decision on your request',
    paragraphs: ['Sign in and open your profile to see it.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'member.status_changed': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria membership record',
    heading: 'Your membership record has changed',
    paragraphs: ['Sign in and open your profile to see it.', unexpected],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'privacy.request_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A privacy request is waiting',
    heading: 'A privacy request is waiting',
    paragraphs: ['Open Privacy requests in the Membership workspace to see it.'],
  },
  'privacy.request_answered': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your request to ICF Nigeria',
    heading: 'There is an answer to your privacy request',
    paragraphs: ['Sign in and open "Your privacy" from Account security to read it.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'fees.waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'Fees are waiting for your decision',
    heading: 'A fee schedule is waiting for your decision',
    paragraphs: ['Open Fee approvals to see it.'],
  },
  'fees.decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'There is a decision on a fee schedule',
    heading: 'There is a decision on a fee schedule',
    paragraphs: ['Open Fees to see it.'],
  },
  'invoice.issued': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'An invoice from ICF Nigeria',
    heading: 'You have a new invoice',
    paragraphs: [
      'Sign in to see what it is for and when it is due.',
      'This message is not a receipt, and it never asks you for card or bank details.',
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'invoice.voided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'An invoice from ICF Nigeria',
    heading: 'An invoice was cancelled',
    paragraphs: ['Do not pay it. Sign in to see your invoices.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'payment.received': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria invoice',
    heading: 'Your payment is recorded',
    paragraphs: [
      'The payment provider confirmed your payment, and it is now on your invoice. Sign in to see the receipt number and your balance.',
      'This message never asks you for card or bank details.',
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'account.updated': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria invoice',
    heading: 'Your payment history has changed',
    paragraphs: [
      'Sign in and open "Your payment history" to see what changed and your balance.',
      'This message never asks you for card or bank details.',
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'finance.approval_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A finance decision is waiting',
    heading: 'Finance has asked for your decision',
    paragraphs: ['Open Finance approvals to see it.'],
  },
  'finance.approval_decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'There is a finance decision',
    heading: 'There is a decision on what you asked for',
    paragraphs: ['Open Corrections, the invoice or Money to check to see it.'],
  },
  'transfer.approval_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A bank transfer waits for your approval',
    heading: 'Finance has proposed whose money a bank transfer is',
    paragraphs: ['Open Transfer approvals to see it. Two different people must approve.'],
  },
  'transfer.decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'There is news about a bank transfer',
    heading: 'A proposal of yours was approved, sent back or stopped',
    paragraphs: ['Open Bank transfers to see it.'],
  },
  'transfer.assigned': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A bank transfer was given to you',
    heading: 'You have been asked to work on a bank transfer',
    paragraphs: ['Open Bank transfers to see it.'],
  },
  'membership.review_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A membership needs a review',
    heading: 'Money for dues went back after a membership was made or renewed',
    paragraphs: ['Open Membership reviews to see it. Nothing changed by itself.'],
  },
  'membership.activated': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria membership',
    heading: 'Your membership is active',
    paragraphs: ['Welcome to ICF Nigeria. Sign in to see your membership period.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'renewal.reminder': {
    stream: 'transactional',
    // The member area always shows the current position, so an old reminder never stays there.
    inPortal: false,
    byEmail: true,
    staleAfterHours: 48,
    onlyIfNeeded: true,
    subject: 'Your ICF Nigeria membership renewal',
    heading: 'Your renewal is not finished',
    paragraphs: [
      'Sign in and open "Renew your membership" to see what is left to do.',
      'If you paid by bank transfer in the last few days, you do not need to do anything.',
      'This message never asks you for card or bank details.',
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'membership.renewed': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria membership',
    heading: 'Your membership is renewed',
    paragraphs: ['Thank you. Sign in to see your new membership period.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'membership.lapsed': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria membership',
    heading: 'Your membership has lapsed',
    paragraphs: [
      'Your dues were not settled in time. You keep your Chapter ID and your record.',
      'Sign in to see how to renew. If you have paid, tell ICF Nigeria.',
    ],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'renewal.approval_waiting': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A renewal decision is waiting',
    heading: 'Renewal dates or an exemption are waiting for your decision',
    paragraphs: ['Open Renewal approvals to see it.'],
  },
  'renewal.approval_decided': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'There is a renewal decision',
    heading: 'There is a decision on the renewal dates or exemption you sent',
    paragraphs: ['Open Renewals, or the invoice, to see it.'],
  },
  'email.change_confirm': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    staleAfterHours: 24,
    subject: 'Confirm your new email address',
    heading: 'Confirm your new email address',
    paragraphs: [
      'Use this link within 24 hours to sign in to the ICF Nigeria Portal with this address from now on.',
      ignore,
    ],
    action: { label: 'Use this address', link: 'change_email' },
    sentTo: 'new_address',
  },
  'email.recovery_started': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'Your ICF Nigeria Portal account',
    heading: 'Your sign-in address is about to change',
    paragraphs: [
      'ICF Nigeria has agreed to move your account to a new email address, because we were told that you can no longer use this one.',
      'If this is wrong, tell ICF Nigeria at once.',
    ],
    sentTo: 'old_address',
  },
  'email.changed': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'Your ICF Nigeria Portal account',
    heading: 'Your sign-in address has changed',
    paragraphs: [
      'This address no longer signs in to the ICF Nigeria Portal.',
      'If you did not change it, tell ICF Nigeria at once.',
    ],
    sentTo: 'old_address',
  },
  'access.invited': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'Your ICF Nigeria Portal access',
    heading: 'You have been given access to the portal',
    paragraphs: [
      'Use this link within 72 hours to choose your own password. Then sign in and set up two-step verification.',
      'If the link has expired, use "Forgotten your password?" on the sign-in page.',
      unexpected,
    ],
    action: { label: 'Choose your password', link: 'password' },
    linkHours: 72,
  },
  'access.two_step_reset': {
    stream: 'transactional',
    inPortal: false,
    byEmail: true,
    subject: 'Your ICF Nigeria Portal access',
    heading: 'Your two-step verification has been reset',
    paragraphs: [
      'Use this link within 72 hours to choose a new password. Then sign in and set up two-step verification again.',
      'If the link has expired, use "Forgotten your password?" on the sign-in page.',
      unexpected,
    ],
    action: { label: 'Choose a new password', link: 'password' },
    linkHours: 72,
  },
  'access.role_changed': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'Your ICF Nigeria Portal access has changed',
    heading: 'Your access has changed',
    paragraphs: ['You have been given a new role in the portal. Sign in to see it.', unexpected],
    action: { label: 'Sign in', link: 'sign_in' },
  },
  'file.ready': {
    stream: 'transactional',
    inPortal: true,
    byEmail: false,
    subject: 'A file you added',
    heading: 'Your file is ready',
    paragraphs: ['A file you added has passed its checks.'],
  },
  'file.refused': {
    stream: 'transactional',
    inPortal: true,
    byEmail: true,
    subject: 'A file you added to the ICF Nigeria Portal',
    heading: 'A file you added was not accepted',
    paragraphs: ['A file you added did not pass its checks and was not kept. Sign in to see why.'],
    action: { label: 'Sign in', link: 'sign_in' },
  },
} as const satisfies Record<string, MessageKind>;

export type MessageKindName = keyof typeof messageKinds;
export const isMessageKind = (name: string): name is MessageKindName =>
  Object.hasOwn(messageKinds, name);
export const messageKind = (name: MessageKindName): MessageKind => messageKinds[name];
