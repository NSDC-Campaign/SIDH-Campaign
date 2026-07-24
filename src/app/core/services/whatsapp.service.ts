import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import {
  CreateWhatsAppTemplateRequest,
  RetryFailedWhatsAppResponse,
  SendWhatsAppMessageRequest,
  WhatsAppDeliveryReport,
  WhatsAppLogQuery,
  WhatsAppMessage,
  WhatsAppStatus,
  WhatsAppTemplate,
  WhatsAppTemplateCreateResponse,
} from '../models/whatsapp.models';

@Injectable({ providedIn: 'root' })
export class WhatsAppService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/whatsapp`;

  send(request: SendWhatsAppMessageRequest): Observable<ApiResponse<WhatsAppMessage>> {
    return this.http.post<ApiResponse<WhatsAppMessage>>(`${this.baseUrl}/send`, request);
  }

  getStatus(whatsAppLogId: number): Observable<ApiResponse<WhatsAppStatus>> {
    return this.http.get<ApiResponse<WhatsAppStatus>>(`${this.baseUrl}/status/${whatsAppLogId}`);
  }

  retry(whatsAppLogId: number): Observable<ApiResponse<WhatsAppMessage>> {
    return this.http.post<ApiResponse<WhatsAppMessage>>(`${this.baseUrl}/retry/${whatsAppLogId}`, {});
  }

  retryFailed(campaignId?: number | null, maxMessages?: number | null): Observable<ApiResponse<RetryFailedWhatsAppResponse>> {
    return this.http.post<ApiResponse<RetryFailedWhatsAppResponse>>(`${this.baseUrl}/retry-failed`, {
      campaignId: campaignId ?? null,
      maxMessages: maxMessages ?? null,
    });
  }

  getTemplates(providerId?: number | null): Observable<ApiResponse<WhatsAppTemplate[]>> {
    let params = new HttpParams();
    if (providerId != null) params = params.set('providerId', providerId);
    return this.http.get<ApiResponse<WhatsAppTemplate[]>>(`${this.baseUrl}/templates`, { params });
  }

  createTemplate(request: CreateWhatsAppTemplateRequest): Observable<ApiResponse<WhatsAppTemplateCreateResponse>> {
    return this.http.post<ApiResponse<WhatsAppTemplateCreateResponse>>(`${this.baseUrl}/templates`, request);
  }

  getLogs(query: WhatsAppLogQuery): Observable<ApiResponse<PagedResult<WhatsAppMessage>>> {
    let params = new HttpParams()
      .set('page', query.page)
      .set('pageSize', query.pageSize);

    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.templateName) params = params.set('templateName', query.templateName);
    if (query.campaignId != null) params = params.set('campaignId', query.campaignId);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortDescending != null) params = params.set('sortDescending', query.sortDescending);

    return this.http.get<ApiResponse<PagedResult<WhatsAppMessage>>>(`${this.baseUrl}/logs`, { params });
  }

  getDeliveryReport(
    campaignId?: number | null,
    fromDate?: string | null,
    toDate?: string | null,
  ): Observable<ApiResponse<WhatsAppDeliveryReport>> {
    let params = new HttpParams();
    if (campaignId != null) params = params.set('campaignId', campaignId);
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);

    return this.http.get<ApiResponse<WhatsAppDeliveryReport>>(`${this.baseUrl}/delivery-report`, { params });
  }
}
