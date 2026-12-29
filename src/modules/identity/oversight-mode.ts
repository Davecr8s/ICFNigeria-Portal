import { getEnv } from '@/platform/config/env';

/** Closed until the President and the Secretary have agreed that the super admin sees members (D15). */
export const oversightOpen = () => getEnv().MEMBER_OVERSIGHT_MODE === 'open';
