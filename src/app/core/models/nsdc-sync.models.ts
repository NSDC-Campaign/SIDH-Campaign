/** GET /api/nsdc-sync/status: settings, counts and recent runs of the NSDC candidate sync. No names or numbers. */
export interface NsdcSyncStatus {
  tablesExist: boolean;
  missingSettings: string[];
  usedByApp: boolean;
  scheduleEnabled: boolean;
  scheduleText: string;
  schemes: string;
  includeMissingCandidates: boolean;
  /** The on-screen "Automatic sync" switch; off by default. When off, only a user starts a sync. */
  autoSyncEnabled: boolean;
  autoSyncSinceUtc: string | null;
  /** The next half-yearly full sync, when the schedule and automatic sync are on. */
  nextScheduledUtc: string | null;
  /** The nightly sync of the previous day's certificates is set up on the server. */
  dailyEnabled: boolean;
  /** Indian time (HH:mm) of the daily sync. */
  dailyAtIst: string;
  /** The next daily sync, when it and automatic sync are on. */
  nextDailyUtc: string | null;
  rows: number;
  candidates: number;
  notSeen: number;
  perScheme: NsdcSchemeCount[];
  resumeNote: string | null;
  runs: NsdcSyncRun[];
  /** States that can be synced on their own, spelled as NSDC's state filter expects them. */
  stateOptions: string[];
  perState: NsdcStateRow[];
  /** NSDC calls made at the same time. */
  parallel: number;
  /** Today in India (yyyy-MM-dd): the latest To date "Sync by date" accepts. */
  todayIst: string;
  /** Default From date of "Sync by date" (yyyy-MM-dd): the day the last complete full sync began; null if none has. */
  defaultFromDate: string | null;
  /** When the last complete full sync began; null if none has finished. */
  lastFullSyncStartedUtc: string | null;
  /** Longest "Sync by date" range, in months. */
  maxDateRangeMonths: number;
}

/** One state on the sync page. "" is candidates whose state is blank or unknown. Counts and dates only. */
export interface NsdcStateRow {
  state: string;
  rows: number;
  candidates: number;
  notSeen: number;
  lastSyncedAt: string | null;
  lastSyncedBy: 'Full' | 'State' | string | null;
  lastSyncedRunId: number | null;
  /** The latest sync of this state on its own, when newer than the last complete full sync. */
  lastAttemptAt: string | null;
  lastAttemptStatus: string | null;
  lastAttemptError: string | null;
  /** NSDC returned no records for this state (check the spelling). */
  lastAttemptEmpty: boolean;
}

export interface NsdcSchemeCount {
  scheme: string;
  rows: number;
  candidates: number;
  notSeen: number;
}

export interface NsdcSyncRun {
  id: number;
  status: 'Queued' | 'Running' | 'Succeeded' | 'Failed' | 'Stopped' | string;
  trigger: 'Schedule' | 'Daily' | 'Manual' | string;
  schemes: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  pagesFetched: number;
  totalReported: number;
  recordsReceived: number;
  inserted: number;
  updated: number;
  unchanged: number;
  duplicates: number;
  skipped: number;
  markedMissing: number;
  returned: number;
  error: string | null;
  /** True from "Stop sync" until the running sync has stopped. */
  stopping?: boolean;
  /** The states synced; empty for a full sync. */
  states: string[];
  /** Certificate issue dates of a "Sync by date" run (yyyy-MM-dd, inclusive); null for a run not limited by date. */
  fromDate: string | null;
  toDate: string | null;
  /** Parts of the run (one per scheme, or per scheme and state) and how many finished. */
  parts: number;
  partsDone: number;
  /** The earlier run this one continued, when it picked up where that one stopped. */
  continuesRunId: number | null;
}
