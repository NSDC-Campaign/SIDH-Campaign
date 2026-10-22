import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { PagedResult } from '../models/paged-result';
import { AddSuppressionRequest, Suppression, SuppressionQuery } from '../models/suppression.models';

/** The do-not-contact list: people who asked not to be contacted, by reference ID. */
@Injectable({ providedIn: 'root' })
export class SuppressionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/suppressions`;

  list(query: SuppressionQuery): Observable<ApiResponse<PagedResult<Suppression>>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.channel) params = params.set('channel', query.channel);
    if (query.includeRemoved) params = params.set('includeRemoved', true);
    return this.http.get<ApiResponse<PagedResult<Suppression>>>(this.baseUrl, { params });
  }

  add(request: AddSuppressionRequest): Observable<ApiResponse<Suppression>> {
    return this.http.post<ApiResponse<Suppression>>(this.baseUrl, request);
  }

  remove(id: number, note?: string): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.baseUrl}/${id}`, { body: { note } });
  }
}
