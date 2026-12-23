import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import {
  CampaignAudienceRequest,
  CampaignDashboard,
  CampaignDetail,
  CampaignExecutionResult,
  CampaignHistoryEntry,
  CampaignRun,
  CampaignSmsCheck,
  CampaignSmsCount,
  CampaignQuery,
  CampaignRecipient,
  CampaignRecipientQuery,
  CampaignSummary,
  CreateCampaignRequest,
  DialerCampaignList,
  ExecuteCampaignRequest,
  CampaignPushPreview,
  HeldBackPage,
  HeldBackPageRequest,
  CampaignCandidateCount,
  CampaignCandidatePage,
  GeneratedFormLink,
  GenerateFormLinksRequest,
  DialerPushRequest,
  DialerPushResult,
  DialerUpload,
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

  /** Dialer campaigns from the Smartflo portal, for the campaign form. The API keeps the list for a few minutes; `refresh` asks Smartflo again. */
  getDialerCampaigns(refresh = false): Observable<ApiResponse<DialerCampaignList>> {
    const params = refresh ? new HttpParams().set('refresh', true) : undefined;
    return this.http.get<ApiResponse<DialerCampaignList>>(`${this.baseUrl}/dialer-campaigns`, { params });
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

  execute(id: number, request: ExecuteCampaignRequest): Observable<ApiResponse<CampaignExecutionResult>> {
    return this.http.post<ApiResponse<CampaignExecutionResult>>(`${this.baseUrl}/${id}/execute`, request);
  }

  /** Background sending (SMS): the server sends to the whole audience in batches; this returns at once. */
  startRun(id: number, request: ExecuteCampaignRequest): Observable<ApiResponse<CampaignRun>> {
    return this.http.post<ApiResponse<CampaignRun>>(`${this.baseUrl}/${id}/runs`, request);
  }

  /** The campaign's newest background send and its progress (data is null when it has none). */
  getCurrentRun(id: number): Observable<ApiResponse<CampaignRun | null>> {
    return this.http.get<ApiResponse<CampaignRun | null>>(`${this.baseUrl}/${id}/runs/current`);
  }

  changeRun(id: number, runId: number, action: 'pause' | 'resume' | 'stop'): Observable<ApiResponse<CampaignRun>> {
    return this.http.post<ApiResponse<CampaignRun>>(`${this.baseUrl}/${id}/runs/${runId}/${action}`, {});
  }

  /** How many people the same request would send to in each language. Sends nothing. */
  countSms(id: number, request: ExecuteCampaignRequest): Observable<ApiResponse<CampaignSmsCount>> {
    return this.http.post<ApiResponse<CampaignSmsCount>>(`${this.baseUrl}/${id}/sms-count`, request);
  }

  /** What an SMS campaign will send (the message in each language) and anything that stops it. Sends nothing. */
  checkSms(id: number): Observable<ApiResponse<CampaignSmsCheck>> {
    return this.http.get<ApiResponse<CampaignSmsCheck>>(`${this.baseUrl}/${id}/sms-check`);
  }

  /** Sends the campaign's own SMS, in one of its languages, to one number, which is not saved. */
  sendTestSms(id: number, mobileNumber: string, language: string): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/${id}/test-sms`, { mobileNumber, language });
  }

  /** The operator's answer for a file with no clear answer, after checking the Tata Tele portal. */
  resolveSmsFile(id: number, runId: number, fileId: number, wasSent: boolean): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/${id}/runs/${runId}/files/${fileId}/resolve`, { wasSent });
  }

  /** Generates encoded per-candidate form links without sending anything. */
  generateLinks(id: number, request: GenerateFormLinksRequest): Observable<ApiResponse<GeneratedFormLink[]>> {
    return this.http.post<ApiResponse<GeneratedFormLink[]>>(`${this.baseUrl}/${id}/generate-links`, request);
  }

  /** What a push would send, including earlier-campaign non-responders held back for review. */
  getPushPreview(id: number, request: DialerPushRequest): Observable<ApiResponse<CampaignPushPreview>> {
    return this.http.post<ApiResponse<CampaignPushPreview>>(`${this.baseUrl}/${id}/push-preview`, request);
  }

  /**
   * Who a send on any channel would reach — included by default, already contacted
   * by this campaign, or non-responders from an earlier one. Same rules as the send.
   */
  getAudiencePreview(id: number, request: CampaignAudienceRequest): Observable<ApiResponse<CampaignPushPreview>> {
    return this.http.post<ApiResponse<CampaignPushPreview>>(`${this.baseUrl}/${id}/audience-preview`, request);
  }

  /** One page of the review's "didn't respond earlier" group, searchable by reference ID or name. */
  getPendingPage(id: number, request: HeldBackPageRequest): Observable<ApiResponse<HeldBackPage>> {
    return this.http.post<ApiResponse<HeldBackPage>>(`${this.baseUrl}/${id}/audience-preview/pending`, request);
  }

  /** How many candidates SIDH holds in the campaign's target states: a number only, no candidate details. */
  getCandidateCount(id: number): Observable<ApiResponse<CampaignCandidateCount>> {
    return this.http.get<ApiResponse<CampaignCandidateCount>>(`${this.baseUrl}/${id}/candidate-count`);
  }

  /** One page of the campaign's audience for the picker (masked phones), searched on the server. */
  getCampaignCandidates(id: number, search: string, page: number, pageSize: number): Observable<ApiResponse<CampaignCandidatePage>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    return this.http.get<ApiResponse<CampaignCandidatePage>>(`${this.baseUrl}/${id}/candidates`, { params });
  }

  /** Pushes the campaign's candidates (phone + form URLs) to its campaign in the dialer. */
  pushToDialer(id: number, request: DialerPushRequest): Observable<ApiResponse<DialerPushResult>> {
    return this.http.post<ApiResponse<DialerPushResult>>(`${this.baseUrl}/${id}/push-to-dialer`, request);
  }

  /** Bulk-upload history for a campaign, newest first. */
  getDialerUploads(id: number): Observable<ApiResponse<DialerUpload[]>> {
    return this.http.get<ApiResponse<DialerUpload[]>>(`${this.baseUrl}/${id}/dialer-uploads`);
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
