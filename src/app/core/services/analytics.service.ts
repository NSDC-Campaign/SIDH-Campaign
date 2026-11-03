import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { AnalyticsDashboard, AnalyticsFilter } from '../models/analytics.models';

/** The analytics dashboard: one aggregated request per filter change, never one per chart. */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/analytics`;

  getDashboard(filter: AnalyticsFilter): Observable<ApiResponse<AnalyticsDashboard>> {
    let params = new HttpParams();
    if (filter.from) params = params.set('from', filter.from);
    if (filter.to) params = params.set('to', filter.to);
    if (filter.stateIds.length > 0) params = params.set('stateIds', filter.stateIds.join(','));
    if (filter.channels.length > 0) params = params.set('channels', filter.channels.join(','));
    if (filter.campaignId != null) params = params.set('campaignId', filter.campaignId);
    return this.http.get<ApiResponse<AnalyticsDashboard>>(`${this.baseUrl}/dashboard`, { params });
  }
}
