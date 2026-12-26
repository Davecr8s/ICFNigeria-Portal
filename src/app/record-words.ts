import type {
  ApprovalRow,
  DecisionStatus,
  MinutesAudience,
  MinutesState,
  RecordProblem,
} from '@/modules/governance';
import type { Tone } from '@/ui/status';

export const recordProblems: Record<RecordProblem, string> = {
  not_allowed: 'You cannot do this.',
  closed: 'Minutes and decisions are not open yet.',
  confirmation_needed: 'Confirm that it is you, then try again.',
  invalid_input:
    'Check what you filled in. Something is missing, too short or too long, or a day is in the future.',
  not_found: 'This record was not found.',
  not_open: 'This is not possible any more. Load the page again to see how it stands.',
  changed: 'This changed after you opened the page. Load it again and read it first.',
  waiting: 'This version is waiting for approval. Withdraw it before you change anything.',
  file_not_ready: 'The file is still being checked, or was refused.',
  file_used: 'This file is already used. Each file belongs to one meeting, and only once.',
  reason_away: 'Say why you stand in for the President.',
  own_minutes: 'You had a part in these minutes, so someone else must decide.',
  not_shared: 'The Board cannot see these minutes now, so there is nothing to close.',
  needs_approved_minutes: 'A decision can be recorded only from approved minutes.',
  approval_not_found:
    'No answered approval that can be joined has this number. Copy it from the list of approvals.',
  already_linked: 'This decision is already joined to that approval.',
};
export const minutesStateNames: Record<MinutesState, string> = {
  draft: 'Draft',
  waiting: 'Waiting for approval',
  approved: 'Approved',
  returned: 'Returned',
  withdrawn: 'Withdrawn',
};
export const minutesStateTones: Record<MinutesState, Tone> = {
  draft: 'neutral',
  waiting: 'warning',
  approved: 'success',
  returned: 'warning',
  withdrawn: 'neutral',
};
export const minutesAudienceNames: Record<MinutesAudience, string> = {
  officers: 'Secretary and President only',
  board: 'The whole Board, once approved',
};
export const decisionStatusNames: Record<DecisionStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  done: 'Done',
  superseded: 'Replaced by another decision',
};
export const decisionStatusTones: Record<DecisionStatus, Tone> = {
  open: 'info',
  in_progress: 'warning',
  done: 'success',
  superseded: 'neutral',
};
export const approvalKindNames: Record<string, string> = {
  application: 'Membership application',
  member_change: 'Change to a member record',
  fee_schedule: 'Fees',
  payment_match: 'Bank transfer',
  adjustment: 'Correction of money',
  renewal_cycle: 'Renewal dates or exemption',
  instalment_plan: 'Instalment plan',
  finance_exception: 'Closing of a money question',
  finance_difference: 'Difference with the bank',
  interim_register: 'January register',
  event_publication: 'Event',
  event_change: 'Change to an event',
  attendance_rule: 'Attendance rule',
  certificate_template: 'Certificate design',
  certificate_release: 'List of people who qualify',
  certificate_change: 'Correction or withdrawal of a certificate',
  member_notice: 'Notice to members',
  member_resource: 'Resource for members',
};
export const approvalResults: Record<ApprovalRow['result'], [Tone, string]> = {
  approved: ['success', 'Approved'],
  returned: ['warning', 'Returned'],
  declined: ['neutral', 'Declined'],
};
