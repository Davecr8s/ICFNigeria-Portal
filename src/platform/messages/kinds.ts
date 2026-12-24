export interface MessageKind {
  /** Optional messages go only to people who agreed, and none exist yet. */
  stream: 'transactional' | 'optional';
  /** Also, or only, shown on the person's Messages page. */
  inPortal: boolean;
  byEmail: boolean;
  /** Not sent if it has waited longer than this, because it would only confuse. */
  staleAfterHours?: number;
  /** Neutral: a subject can be read on a locked phone or by someone else. */
  subject: string;
  heading: string;
  paragraphs: readonly string[];
  /** The link is made when the message is sent, and is never stored with it. */
  action?: { label: string; link: 'password' | 'confirm_email' | 'sign_in' };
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
