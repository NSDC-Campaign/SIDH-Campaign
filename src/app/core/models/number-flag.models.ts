// Contracts for "Numbers to fix" — candidates whose number an agent found to be wrong (api/number-flags).

export type NumberFlagReason = 'WrongNumber' | 'InvalidNumber';

export const NUMBER_FLAG_REASONS: { value: NumberFlagReason; label: string }[] = [
  { value: 'WrongNumber', label: 'Wrong number (reaches someone else)' },
  { value: 'InvalidNumber', label: 'Invalid number (does not exist)' },
];

export interface NumberFlag {
  numberFlagId: number;
  referenceId: string;
  /** The candidate's state as SIDH reports it now; null when SIDH no longer returns them. */
  state: string | null;
  stateId: number | null;
  inSidh: boolean;
  reason: NumberFlagReason | string;
  reasonLabel: string;
  channel: string;
  source: string;
  /** The evidence, e.g. the disposition the agent chose. */
  detail: string | null;
  campaignId: number | null;
  campaignName: string | null;
  /** The dialer's ID for the agent whose disposition raised the flag. */
  agent: string | null;
  flaggedDate: string;
  clearedDate: string | null;
  /** True when staff cleared it; false when a later answered call did. */
  clearedByStaff: boolean;
  clearedNote: string | null;
}

export interface NumberFlagQuery {
  page: number;
  pageSize: number;
  search?: string;
  stateId?: number | null;
  reason?: string;
  includeCleared?: boolean;
}
