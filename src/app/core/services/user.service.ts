import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { CreateUserRequest, StaffUserList, UpdateUserRequest } from '../models/user.models';

/**
 * Staff accounts, for administrators. Saving answers with `data: 'email-failed'` when the account was saved but the
 * e-mail with the link could not be sent.
 */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users`;

  list(): Observable<ApiResponse<StaffUserList>> {
    return this.http.get<ApiResponse<StaffUserList>>(this.baseUrl);
  }

  create(request: CreateUserRequest): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(this.baseUrl, request);
  }

  update(userId: number, request: UpdateUserRequest): Observable<ApiResponse<string>> {
    return this.http.put<ApiResponse<string>>(`${this.baseUrl}/${userId}`, request);
  }

  resendInvite(userId: number): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/${userId}/invite`, {});
  }

  setActive(userId: number, active: boolean): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/${userId}/${active ? 'activate' : 'deactivate'}`, {});
  }
}
