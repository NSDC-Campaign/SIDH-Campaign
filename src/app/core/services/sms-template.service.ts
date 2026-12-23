import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { RegisterSmsTemplateRequest, SmsTemplate, TataSmsTemplateList, UpsertTemplateLanguageRequest } from '../models/sms-template.models';

@Injectable({ providedIn: 'root' })
export class SmsTemplateService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/sms-templates`;

  getTemplates(): Observable<ApiResponse<SmsTemplate[]>> {
    return this.http.get<ApiResponse<SmsTemplate[]>>(this.baseUrl);
  }

  /** The approved templates from Tata Tele; `refresh` asks Tata again instead of using the list of the last minutes. */
  getTataTemplates(refresh: boolean): Observable<ApiResponse<TataSmsTemplateList>> {
    return this.http.get<ApiResponse<TataSmsTemplateList>>(`${this.baseUrl}/tata`, { params: { refresh } });
  }

  create(templateName: string): Observable<ApiResponse<SmsTemplate>> {
    return this.http.post<ApiResponse<SmsTemplate>>(this.baseUrl, { templateName });
  }

  update(id: number, templateName: string, isActive: boolean): Observable<ApiResponse<SmsTemplate>> {
    return this.http.put<ApiResponse<SmsTemplate>>(`${this.baseUrl}/${id}`, { templateName, isActive });
  }

  delete(id: number): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.baseUrl}/${id}`);
  }

  upsertLanguage(id: number, request: UpsertTemplateLanguageRequest): Observable<ApiResponse<SmsTemplate>> {
    return this.http.post<ApiResponse<SmsTemplate>>(`${this.baseUrl}/${id}/languages`, request);
  }

  /** Registers the template with MSG91 (addTemplate) to obtain a sendable template id. */
  register(id: number, request: RegisterSmsTemplateRequest): Observable<ApiResponse<SmsTemplate>> {
    return this.http.post<ApiResponse<SmsTemplate>>(`${this.baseUrl}/${id}/register`, request);
  }

  deleteLanguage(templateLanguageId: number): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.baseUrl}/languages/${templateLanguageId}`);
  }

  getVariables(): Observable<ApiResponse<string[]>> {
    return this.http.get<ApiResponse<string[]>>(`${this.baseUrl}/variables`);
  }
}
