// Contracts for the do-not-contact list (api/suppressions).

export type SuppressionChannel = 'All' | 'SMS' | 'WhatsApp' | 'Voice';

export const SUPPRESSION_CHANNELS: { value: SuppressionChannel; label: string }[] = [
  { value: 'All', label: 'All channels' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Voice', label: 'Calls (agent-assisted and IVRS)' },
];

export interface Suppression {
  suppressionId: number;
  referenceId: string;
  channel: string;
  reason: string;
  note: string | null;
  createdDate: string;
  /** True when a staff member recorded it; false when the person used their own form link. */
  recordedByStaff: boolean;
  removedDate: string | null;
}

export interface AddSuppressionRequest {
  referenceId: string;
  channel: SuppressionChannel;
  reason?: 'StaffRecorded' | 'ClientInstruction' | 'Other';
  note?: string;
}

export interface SuppressionQuery {
  page: number;
  pageSize: number;
  search?: string;
  channel?: string;
  includeRemoved?: boolean;
}
