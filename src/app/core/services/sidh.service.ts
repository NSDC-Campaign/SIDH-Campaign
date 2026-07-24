import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { SidhCandidateSummary } from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class SidhService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/sidh`;

  getCandidates(): Observable<ApiResponse<SidhCandidateSummary[]>> {
    return this.http.get<ApiResponse<SidhCandidateSummary[]>>(`${this.baseUrl}/candidates`);
  }
}
