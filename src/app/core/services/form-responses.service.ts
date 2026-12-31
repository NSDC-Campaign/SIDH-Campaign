import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import {
  FieldValueCount,
  FormAnswersRequest,
  FormResponseQueryRequest,
  FormResponseRow,
  FormResponseSchema,
  FormResponseStats,
  PagedResult,
} from '../models/form-response.models';

@Injectable({ providedIn: 'root' })
export class FormResponsesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/forms`;

  /** Distinct fields + values for a form: columns to show and options to filter by. */
  getSchema(formId: number, campaignId?: number | null): Observable<ApiResponse<FormResponseSchema>> {
    let params = new HttpParams();
    if (campaignId != null) params = params.set('campaignId', campaignId);
    return this.http.get<ApiResponse<FormResponseSchema>>(`${this.baseUrl}/${formId}/response-schema`, { params });
  }

  /** Paged, filtered responses for a form. Filters are per-field and AND-combined. */
  query(formId: number, request: FormResponseQueryRequest): Observable<ApiResponse<PagedResult<FormResponseRow>>> {
    return this.http.post<ApiResponse<PagedResult<FormResponseRow>>>(`${this.baseUrl}/${formId}/responses`, request);
  }

  /** Every response the filters match (paging is ignored), as an Excel file. */
  exportExcel(formId: number, request: FormResponseQueryRequest): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.baseUrl}/${formId}/responses/export`, request, { responseType: 'blob', observe: 'response' });
  }

  /** Completion dashboard for a form: sent vs submitted + per-field breakdown for the filters. */
  stats(formId: number, request: FormResponseQueryRequest): Observable<ApiResponse<FormResponseStats>> {
    return this.http.post<ApiResponse<FormResponseStats>>(`${this.baseUrl}/${formId}/response-stats`, request);
  }

  /** The different answers to one question, most common first. */
  answers(formId: number, request: FormAnswersRequest): Observable<ApiResponse<PagedResult<FieldValueCount>>> {
    return this.http.post<ApiResponse<PagedResult<FieldValueCount>>>(`${this.baseUrl}/${formId}/response-answers`, request);
  }
}
