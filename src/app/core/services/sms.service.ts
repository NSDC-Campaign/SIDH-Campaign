import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import {
  SendBulkSmsRequest,
  SendSmsRequest,
  SmsBulkResult,
  SmsDeliveryReport,
  SmsLog,
  SmsLogQuery,
  SmsStatus,
} from '../models/sms.models';

@Injectable({ providedIn: 'root' })
export class SmsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/sms`;

  send(request: SendSmsRequest): Observable<ApiResponse<SmsLog>> {
    return this.http.post<ApiResponse<SmsLog>>(`${this.baseUrl}/send`, request);
  }

  sendBulk(request: SendBulkSmsRequest): Observable<ApiResponse<SmsBulkResult>> {
    return this.http.post<ApiResponse<SmsBulkResult>>(`${this.baseUrl}/send-bulk`, request);
  }

  getLogs(query: SmsLogQuery): Observable<ApiResponse<PagedResult<SmsLog>>> {
    let params = new HttpParams()
      .set('page', query.page)
      .set('pageSize', query.pageSize);

    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.campaignId != null) params = params.set('campaignId', query.campaignId);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortDescending != null) params = params.set('sortDescending', query.sortDescending);

    return this.http.get<ApiResponse<PagedResult<SmsLog>>>(`${this.baseUrl}/logs`, { params });
  }

  getStatus(smsLogId: number): Observable<ApiResponse<SmsStatus>> {
    return this.http.get<ApiResponse<SmsStatus>>(`${this.baseUrl}/status/${smsLogId}`);
  }

  retry(smsLogId: number): Observable<ApiResponse<SmsLog>> {
    return this.http.post<ApiResponse<SmsLog>>(`${this.baseUrl}/retry/${smsLogId}`, {});
  }

  getDeliveryReport(
    campaignId?: number | null,
    fromDate?: string | null,
    toDate?: string | null,
  ): Observable<ApiResponse<SmsDeliveryReport>> {
    let params = new HttpParams();
    if (campaignId != null) params = params.set('campaignId', campaignId);
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);

    return this.http.get<ApiResponse<SmsDeliveryReport>>(`${this.baseUrl}/delivery-report`, { params });
  }
}
