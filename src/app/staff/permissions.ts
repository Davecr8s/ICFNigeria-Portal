import type { Permission } from '@/platform/permissions/policy';

export const staffPermissions = [
  'membership_workspace:view',
  'finance_workspace:view',
  'education_workspace:view',
  'governance_workspace:view',
  'system_workspace:view',
] as const satisfies readonly Permission[];
