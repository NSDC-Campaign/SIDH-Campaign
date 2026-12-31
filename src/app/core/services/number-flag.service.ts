import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import { NumberFlag, NumberFlagQuery } from '../models/number-flag.models';

/** "Numbers to fix": candidates whose number an agent found to be wrong, left out of every campaign while flagged. */
@Injectable({ providedIn: 'root' })
export class NumberFlagService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/number-flags`;

  list(query: NumberFlagQuery): Observable<ApiResponse<PagedResult<NumberFlag>>> {
    return this.http.get<ApiResponse<PagedResult<NumberFlag>>>(this.baseUrl, { params: this.params(query) });
  }

  /** The whole list with the same filters, as an Excel file (reference IDs and states only) to send to SIDH. */
  exportExcel(query: Omit<NumberFlagQuery, 'page' | 'pageSize'>): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.baseUrl}/export`, {
      params: this.params({ page: 1, pageSize: 25, ...query }),
      responseType: 'blob',
      observe: 'response',
    });
  }

  clear(id: number, note: string): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/${id}/clear`, { note });
  }

  private params(query: NumberFlagQuery): HttpParams {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.stateId != null) params = params.set('stateId', query.stateId);
    if (query.reason) params = params.set('reason', query.reason);
    if (query.includeCleared) params = params.set('includeCleared', true);
    return params;
  }
}
