export type UserStatus = 'Active' | 'Invited' | 'Deactivated';

/** One staff account on the Users page. */
export interface StaffUser {
  userId: number;
  userName: string;
  fullName: string | null;
  email: string | null;
  /** Several roles (accounts made by hand) are joined with a comma; empty when there is none. */
  role: string;
  status: UserStatus;
  twoStepOn: boolean;
  isSelf: boolean;
  canManage: boolean;
}

export interface RoleOption {
  name: string;
  description: string;
}

/** GET /api/users: the accounts, and the roles the signed-in user may give. */
export interface StaffUserList {
  users: StaffUser[];
  roles: RoleOption[];
}

export interface UpdateUserRequest {
  fullName: string;
  email: string;
  role: string;
}

export interface CreateUserRequest extends UpdateUserRequest {
  userName: string;
}
