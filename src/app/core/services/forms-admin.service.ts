import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { FormMetadata, UpdateFormRequest } from '../models/admin-form.models';

@Injectable({ providedIn: 'root' })
export class FormsAdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/forms`;

  getForms(): Observable<ApiResponse<FormMetadata[]>> {
    return this.http.get<ApiResponse<FormMetadata[]>>(this.baseUrl);
  }

  upload(file: File, formName: string, description: string, version: string): Observable<ApiResponse<FormMetadata>> {
    const data = new FormData();
    data.append('File', file);
    data.append('FormName', formName);
    if (description) data.append('Description', description);
    if (version) data.append('Version', version);
    return this.http.post<ApiResponse<FormMetadata>>(`${this.baseUrl}/upload`, data);
  }

  update(id: number, request: UpdateFormRequest): Observable<ApiResponse<FormMetadata>> {
    return this.http.put<ApiResponse<FormMetadata>>(`${this.baseUrl}/${id}`, request);
  }

  delete(id: number): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.baseUrl}/${id}`);
  }
}
