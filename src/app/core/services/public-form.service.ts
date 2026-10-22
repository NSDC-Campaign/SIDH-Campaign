import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { FormTokenInfo, SubmitFormRequest } from '../models/form.models';

/**
 * Candidate-facing form API. The token is the only credential; no login.
 * Template HTML is downloaded from the API origin's /forms/{file} route.
 */
@Injectable({ providedIn: 'root' })
export class PublicFormService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = environment.apiBaseUrl;
  /** API origin without the trailing /api, e.g. http://localhost:5236 */
  private readonly origin = environment.apiBaseUrl.replace(/\/api\/?$/, '');

  validateToken(token: string): Observable<ApiResponse<FormTokenInfo>> {
    return this.http.get<ApiResponse<FormTokenInfo>>(`${this.apiBase}/forms/token/${encodeURIComponent(token)}`);
  }

  downloadTemplate(htmlFile: string): Observable<string> {
    return this.http.get(`${this.origin}/forms/${encodeURIComponent(htmlFile)}`, { responseType: 'text' });
  }

  /** "Do not contact me": the person withdraws from their own link. Works even if the link has expired. */
  optOut(token: string): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.apiBase}/forms/token/${encodeURIComponent(token)}/opt-out`, {});
  }

  submit(request: SubmitFormRequest): Observable<ApiResponse<number>> {
    return this.http.post<ApiResponse<number>>(`${this.apiBase}/forms/submit`, request);
  }
}
