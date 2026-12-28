// Contracts mirroring the SIDH_Api auth endpoints (api/auth/*).
// All property names use camelCase to match ASP.NET Core's default JSON serialization.

/** Standard response envelope returned by every API endpoint. */
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
}

/** POST /api/auth/login */
export interface LoginRequest {
  userName: string;
  password: string;
}

/** POST /api/auth/refresh-token  &&  POST /api/auth/logout body */
export interface RefreshTokenRequest {
  refreshToken: string;
}

/** POST /api/auth/change-password (requires Bearer token) */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** POST /api/auth/forgot-password */
export interface ForgotPasswordRequest {
  email: string;
}

/** POST /api/auth/reset-password */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

/** `data` payload returned by login and refresh-token. */
export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  /** Minutes without any call to the API after which the server ends the session (older APIs omit it). */
  idleTimeoutMinutes?: number;
  userId: number;
  userName: string;
  fullName: string | null;
  email: string | null;
  roles: string[];
  /**
   * Two-step verification. When `mfaRequired` or `mfaSetupRequired` is true the password
   * was right but NO session was issued (the token fields are empty); `mfaToken` is a
   * short-lived token that authorises only the next step.
   */
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  mfaToken?: string | null;
}

/** Held in memory between the password step and the code / enrolment step. Never persisted. */
export interface PendingMfa {
  token: string;
  userName: string;
  mode: 'verify' | 'setup';
}

/** POST /api/auth/mfa/setup/start and /api/auth/mfa/challenge/setup/start */
export interface MfaSetupStart {
  secret: string;
  otpAuthUri: string;
  issuer: string;
}

/** POST /api/auth/mfa/setup/confirm and /api/auth/mfa/challenge/setup/confirm */
export interface MfaSetupConfirm {
  /** Shown once; the server keeps only hashes. */
  recoveryCodes: string[];
  /** Present when enrolment happened during sign-in: the session the user was waiting for. */
  login: AuthResult | null;
}

/** GET /api/auth/mfa/status */
export interface MfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesRemaining: number;
}

/** The subset of AuthResult we surface to the app as "the current user". */
export interface CurrentUser {
  userId: number;
  userName: string;
  fullName: string | null;
  email: string | null;
  roles: string[];
}

/** The access policies the API enforces (see SIDH_Api Helpers/RoleAccess.cs). */
export type AccessPolicy =
  | 'CandidateDirectory'
  | 'CampaignOperations'
  | 'Messaging'
  | 'ContentManagement'
  | 'Reporting'
  | 'DataProtection'
  | 'UserManagement'
  | 'DataExport';

/** GET /api/auth/access: which policies the signed-in user passes. */
export interface AccessInfo {
  policies: Record<string, boolean>;
}
