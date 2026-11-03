import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { ContactHistory } from '../models/contact-history.models';

/** How often one person was contacted, on which channels and by which campaigns. */
@Injectable({ providedIn: 'root' })
export class ContactHistoryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/contact-history`;

  get(referenceId: string): Observable<ApiResponse<ContactHistory>> {
    return this.http.get<ApiResponse<ContactHistory>>(`${this.baseUrl}/${encodeURIComponent(referenceId.trim())}`);
  }
}
