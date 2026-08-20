import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import {
  CampaignDashboard,
  CampaignDetail,
  CampaignExecutionResult,
  CampaignHistoryEntry,
  CampaignQuery,
  CampaignRecipient,
  CampaignRecipientQuery,
  CampaignSummary,
  CreateCampaignRequest,
  ExecuteCampaignRequest,
  GeneratedFormLink,
  GenerateFormLinksRequest,
  ScheduleCampaignRequest,
} from '../models/campaign.models';

@Injectable({ providedIn: 'root' })
export class CampaignService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/campaigns`;

  getCampaigns(query: CampaignQuery): Observable<ApiResponse<PagedResult<CampaignSummary>>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.channel) params = params.set('channel', query.channel);
    if (query.createdBy != null) params = params.set('createdBy', query.createdBy);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortDescending != null) params = params.set('sortDescending', query.sortDescending);
    return this.http.get<ApiResponse<PagedResult<CampaignSummary>>>(this.baseUrl, { params });
  }

  getCampaign(id: number): Observable<ApiResponse<CampaignDetail>> {
    return this.http.get<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}`);
  }

  create(request: CreateCampaignRequest): Observable<ApiResponse<CampaignDetail>> {
    return this.http.post<ApiResponse<CampaignDetail>>(this.baseUrl, request);
  }

  update(id: number, request: CreateCampaignRequest): Observable<ApiResponse<CampaignDetail>> {
    return this.http.put<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}`, request);
  }

  delete(id: number): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.baseUrl}/${id}`);
  }

  start(id: number): Observable<ApiResponse<CampaignDetail>> {
    return this.http.post<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}/start`, {});
  }

  stop(id: number): Observable<ApiResponse<CampaignDetail>> {
    return this.http.post<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}/stop`, {});
  }

  retry(id: number): Observable<ApiResponse<CampaignDetail>> {
    return this.http.post<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}/retry`, {});
  }

  schedule(id: number, request: ScheduleCampaignRequest): Observable<ApiResponse<CampaignDetail>> {
    return this.http.post<ApiResponse<CampaignDetail>>(`${this.baseUrl}/${id}/schedule`, request);
  }

  execute(id: number, request: ExecuteCampaignRequest): Observable<ApiResponse<CampaignExecutionResult>> {
    return this.http.post<ApiResponse<CampaignExecutionResult>>(`${this.baseUrl}/${id}/execute`, request);
  }

  /** Generates encoded per-candidate form links without sending anything. */
  generateLinks(id: number, request: GenerateFormLinksRequest): Observable<ApiResponse<GeneratedFormLink[]>> {
    return this.http.post<ApiResponse<GeneratedFormLink[]>>(`${this.baseUrl}/${id}/generate-links`, request);
  }

  getDashboard(id: number): Observable<ApiResponse<CampaignDashboard>> {
    return this.http.get<ApiResponse<CampaignDashboard>>(`${this.baseUrl}/${id}/dashboard`);
  }

  getRecipients(id: number, query: CampaignRecipientQuery): Observable<ApiResponse<PagedResult<CampaignRecipient>>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search) params = params.set('search', query.search);
    if (query.deliveryStatus) params = params.set('deliveryStatus', query.deliveryStatus);
    if (query.formSubmitted != null) params = params.set('formSubmitted', query.formSubmitted);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortDescending != null) params = params.set('sortDescending', query.sortDescending);
    return this.http.get<ApiResponse<PagedResult<CampaignRecipient>>>(`${this.baseUrl}/${id}/recipients`, { params });
  }

  getHistory(id: number): Observable<ApiResponse<CampaignHistoryEntry[]>> {
    return this.http.get<ApiResponse<CampaignHistoryEntry[]>>(`${this.baseUrl}/${id}/history`);
  }
}
