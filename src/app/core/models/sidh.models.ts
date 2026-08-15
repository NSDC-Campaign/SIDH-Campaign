// GET /api/sidh/candidates — live from the SIDH service, never stored.
export interface SidhCandidateSummary {
  referenceId: string;
  name: string | null;
  phone: string | null;
  gender: string | null;
  state: string | null;
}
