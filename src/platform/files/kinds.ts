import type { Permission } from '../permissions/policy';

/** Every kind of private file. A file of any other kind cannot be stored or opened. */
export const fileKinds = [
  'credential',
  'headshot',
  'minutes',
  'finance_evidence',
  'receipt',
  'certificate',
  'import_source',
  'history_source',
  'bank_statement',
  'payout_report',
  'event_image',
  'attendance_report',
  'certificate_signature',
  'credit_evidence',
  'handover_evidence',
  'member_resource',
  'website_picture',
] as const;
export type FileKind = (typeof fileKinds)[number];

export const fileTypes = {
  'application/pdf': { name: 'PDF', extensions: ['pdf'] },
  'image/jpeg': { name: 'JPG', extensions: ['jpg', 'jpeg'] },
  'image/png': { name: 'PNG', extensions: ['png'] },
  'text/csv': { name: 'CSV', extensions: ['csv'] },
} as const;
export type FileType = keyof typeof fileTypes;

const megabyte = 1024 * 1024;
const documents: readonly FileType[] = ['application/pdf', 'image/jpeg', 'image/png'];

export interface KindRule {
  label: string;
  /** Technical defaults, not ICF Nigeria decisions. */
  maxBytes: number;
  types: readonly FileType[];
  /** Extra help beside the file field. */
  hint?: string;
  /** Who may add one. Null means that only the portal itself creates it. */
  upload: Permission | null;
  /**
   * Drawn again as a new image, which drops hidden details such as the place it was taken. `large` is for a picture as
   * wide as a screen, and keeps the see-through parts of a logo.
   */
  rebuild?: true | 'large';
  /** Whoever added it gets no email about the check, because the page they work on shows it. */
  quiet?: true;
}

export const kindRules: Readonly<Record<FileKind, KindRule>> = {
  credential: {
    label: 'Credential or supporting document',
    maxBytes: 10 * megabyte,
    types: documents,
    upload: 'credential_file:upload',
  },
  headshot: {
    label: 'Headshot',
    maxBytes: 5 * megabyte,
    types: ['image/jpeg', 'image/png'],
    upload: 'headshot_file:upload',
    rebuild: true,
  },
  minutes: {
    label: 'Minutes',
    maxBytes: 10 * megabyte,
    types: ['application/pdf'],
    upload: 'minutes_file:upload',
  },
  finance_evidence: {
    label: 'Financial evidence',
    maxBytes: 10 * megabyte,
    types: documents,
    upload: 'finance_file:upload',
  },
  receipt: {
    label: 'Receipt',
    maxBytes: 10 * megabyte,
    types: ['application/pdf'],
    upload: null,
  },
  certificate: {
    label: 'Certificate',
    maxBytes: 10 * megabyte,
    types: ['application/pdf'],
    upload: null,
  },
  certificate_signature: {
    label: 'Signature',
    maxBytes: 2 * megabyte,
    types: ['image/jpeg', 'image/png'],
    hint: 'Dark ink on a white background.',
    upload: 'certificate:prepare',
    rebuild: true,
  },
  credit_evidence: {
    label: 'Proof of the authority for credit',
    maxBytes: 10 * megabyte,
    types: documents,
    upload: 'certificate:credit',
  },
  handover_evidence: {
    label: 'Proof of the approval',
    maxBytes: 10 * megabyte,
    types: documents,
    upload: 'handover:request',
  },
  member_resource: {
    label: 'Document for members',
    maxBytes: 10 * megabyte,
    types: ['application/pdf'],
    upload: 'resource:draft',
  },
  import_source: {
    label: 'File to import',
    maxBytes: 5 * megabyte,
    types: ['text/csv'],
    hint: 'In Excel, choose Save As, then "CSV UTF-8".',
    upload: 'import:prepare',
  },
  history_source: {
    label: 'File to check',
    maxBytes: 5 * megabyte,
    types: ['text/csv'],
    hint: 'In Excel, choose Save As, then "CSV UTF-8".',
    upload: 'history:prepare',
  },
  bank_statement: {
    label: 'Bank statement',
    maxBytes: 5 * megabyte,
    types: ['text/csv'],
    hint: "As your bank gives it, or with the portal's own headings.",
    upload: 'bank_file:upload',
  },
  payout_report: {
    label: 'Payout report',
    maxBytes: 5 * megabyte,
    types: ['text/csv'],
    hint: 'With the headings Reference, Paid on, Kind, Currency, Gross, Fees and Net.',
    upload: 'settlement:manage',
  },
  event_image: {
    label: 'Picture',
    maxBytes: 5 * megabyte,
    types: ['image/jpeg', 'image/png'],
    upload: 'event:draft',
    rebuild: true,
  },
  attendance_report: {
    label: 'Attendance report',
    maxBytes: 5 * megabyte,
    types: ['text/csv'],
    hint: 'As Zoom gives it, or with the headings of our template.',
    upload: 'attendance:manage',
  },
  website_picture: {
    label: 'Picture for the website',
    maxBytes: 10 * megabyte,
    types: ['image/jpeg', 'image/png'],
    upload: 'website:edit',
    rebuild: 'large',
    quiet: true,
  },
};
export const largestFile = Math.max(...fileKinds.map((kind) => kindRules[kind].maxBytes));

/** Why the check refused a file. Stored and shown, so it never holds a file name. */
export const refusals = {
  wrong_type: 'The file is not what its name says, or this kind of file is not accepted.',
  damaged: 'The file is damaged or incomplete.',
  locked: 'The file is locked with a password, so it cannot be checked.',
  active_content: 'The document contains a script, program or hidden attachment.',
  unsafe: 'The file did not pass the safety check.',
} as const;
export type Refusal = keyof typeof refusals;
