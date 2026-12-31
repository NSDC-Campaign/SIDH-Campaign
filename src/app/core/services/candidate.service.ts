import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { CandidateCampaignOption, CandidateCount, CandidatePage, CandidateQuery } from '../models/candidate.models';

/** People by what happened to them: a page of the list, the total (asked for separately), and an Excel download. */
@Injectable({ providedIn: 'root' })
export class CandidateService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/candidates`;

  list(query: CandidateQuery, page: number, pageSize: number): Observable<ApiResponse<CandidatePage>> {
    const params = this.params(query).set('page', page).set('pageSize', pageSize);
    return this.http.get<ApiResponse<CandidatePage>>(this.baseUrl, { params });
  }

  count(query: CandidateQuery): Observable<ApiResponse<CandidateCount>> {
    return this.http.get<ApiResponse<CandidateCount>>(`${this.baseUrl}/count`, { params: this.params(query) });
  }

  campaigns(): Observable<ApiResponse<CandidateCampaignOption[]>> {
    return this.http.get<ApiResponse<CandidateCampaignOption[]>>(`${this.baseUrl}/campaigns`);
  }

  exportExcel(query: CandidateQuery): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.baseUrl}/export`, { params: this.params(query), responseType: 'blob', observe: 'response' });
  }

  private params(q: CandidateQuery): HttpParams {
    let params = new HttpParams();
    if (q.status) params = params.set('status', q.status);
    if (q.reason) params = params.set('reason', q.reason);
    if (q.stateId) params = params.set('stateId', q.stateId);
    if (q.campaignId) params = params.set('campaignId', q.campaignId);
    if (q.from) params = params.set('from', q.from);
    if (q.to) params = params.set('to', q.to);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    return params;
  }
}
