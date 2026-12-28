import type { contactEnquiry, supportRequest } from '../database/schema';

/** Short enough to read out on the phone. Made from the number of the request, so both sides see the same. */
export const supportReference = (id: string) => `SR-${id.slice(0, 8).toUpperCase()}`;

export const supportTopics: Record<(typeof supportRequest.$inferSelect)['category'], string> = {
  joining: 'Joining and applications',
  signing_in: 'Signing in and accounts',
  membership: 'Membership and renewals',
  payments: 'Payments and receipts',
  events: 'Events and webinars',
  certificates: 'Certificates',
  profile: 'Profile and records',
  technical: 'Something does not work',
  other: 'Something else',
};

/** The lines of a request, for the email to support. */
export const quoteRequest = (request: typeof supportRequest.$inferSelect): string[] => [
  `Reference: ${supportReference(request.id)}`,
  `Name: ${request.fullName}`,
  `Email: ${request.email}`,
  `About: ${supportTopics[request.category]}`,
  `Subject: ${request.subject}`,
  ...(request.message ?? '').split('\n').filter(Boolean),
];

/** Not the mark of support, so that nobody takes one for the other. */
export const enquiryReference = (id: string) => `CE-${id.slice(0, 8).toUpperCase()}`;

export const enquiryTopics: Record<(typeof contactEnquiry.$inferSelect)['category'], string> = {
  general: 'General enquiry',
  coaching: 'Finding out about coaching',
  events: 'Events and International Coaching Week',
  partnership: 'Partnership and sponsorship',
  media: 'Media and press',
  shop: 'Shop and publications',
  other: 'Something else',
};

/** The lines of an enquiry, for the email to ICF Nigeria. */
export const quoteEnquiry = (enquiry: typeof contactEnquiry.$inferSelect): string[] => [
  `Reference: ${enquiryReference(enquiry.id)}`,
  `Name: ${enquiry.fullName}`,
  `Email: ${enquiry.email}`,
  ...(enquiry.phone ? [`Telephone: ${enquiry.phone}`] : []),
  `About: ${enquiryTopics[enquiry.category]}`,
  `Subject: ${enquiry.subject}`,
  ...(enquiry.message ?? '').split('\n').filter(Boolean),
];
