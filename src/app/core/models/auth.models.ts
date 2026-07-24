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
  userId: number;
  userName: string;
  fullName: string | null;
  email: string | null;
  roles: string[];
}

/** The subset of AuthResult we surface to the app as "the current user". */
export interface CurrentUser {
  userId: number;
  userName: string;
  fullName: string | null;
  email: string | null;
  roles: string[];
}
