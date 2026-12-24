import type { PrivacyStatus } from '@/modules/identity';
import type { Tone } from '@/ui/status';

export const privacyTones: Record<PrivacyStatus, Tone> = {
  received: 'warning',
  assigned: 'info',
  done: 'success',
  declined: 'neutral',
  withdrawn: 'neutral',
};
