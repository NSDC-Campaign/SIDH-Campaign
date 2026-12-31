import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import { CampaignSkipQuery, CampaignSkipRow, CampaignSkipSummary } from '../models/campaign-skip.models';

/** The candidates a campaign skipped: counts by reason, the list, and an Excel download. */
@Injectable({ providedIn: 'root' })
export class CampaignSkipService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/campaigns`;

  summary(campaignId: number): Observable<ApiResponse<CampaignSkipSummary>> {
    return this.http.get<ApiResponse<CampaignSkipSummary>>(`${this.baseUrl}/${campaignId}/skipped/summary`);
  }

  list(campaignId: number, query: CampaignSkipQuery): Observable<ApiResponse<PagedResult<CampaignSkipRow>>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.reason) params = params.set('reason', query.reason);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    return this.http.get<ApiResponse<PagedResult<CampaignSkipRow>>>(`${this.baseUrl}/${campaignId}/skipped`, { params });
  }

  /** The whole list with the same filters, as an Excel file. */
  exportExcel(campaignId: number, query: Pick<CampaignSkipQuery, 'reason' | 'search'>): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    if (query.reason) params = params.set('reason', query.reason);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    return this.http.get(`${this.baseUrl}/${campaignId}/skipped/export`, { params, responseType: 'blob', observe: 'response' });
  }
}
