import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { StateOption } from '../models/sms-template.models';

@Injectable({ providedIn: 'root' })
export class StatesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/states`;

  getStates(): Observable<ApiResponse<StateOption[]>> {
    return this.http.get<ApiResponse<StateOption[]>>(this.baseUrl);
  }
}
