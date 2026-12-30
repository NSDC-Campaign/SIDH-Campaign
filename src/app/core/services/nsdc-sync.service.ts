import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import { NsdcSyncStatus } from '../models/nsdc-sync.models';

/** The quarterly copy of NSDC's certified candidates into the app's database, and syncs of selected states. */
@Injectable({ providedIn: 'root' })
export class NsdcSyncService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/nsdc-sync`;

  status(): Observable<ApiResponse<NsdcSyncStatus>> {
    return this.http.get<ApiResponse<NsdcSyncStatus>>(`${this.baseUrl}/status`);
  }

  /**
   * Queues a sync: of every state, or only of the given states (as offered in stateOptions); of every certificate, or
   * only of those issued from fromDate to toDate (yyyy-MM-dd, both or neither). When one is already waiting or running,
   * that one is returned.
   */
  runNow(
    states: string[] = [],
    fromDate: string | null = null,
    toDate: string | null = null,
  ): Observable<ApiResponse<{ runId: number; queued: boolean }>> {
    const body = fromDate && toDate ? { states, fromDate, toDate } : { states };
    return this.http.post<ApiResponse<{ runId: number; queued: boolean }>>(`${this.baseUrl}/run`, body);
  }

  /** Stops a waiting or running sync (the app is not restarted). What was saved is kept, and the same sync continues from there. */
  stop(runId: number): Observable<ApiResponse<{ runId: number; stopped: boolean }>> {
    return this.http.post<ApiResponse<{ runId: number; stopped: boolean }>>(`${this.baseUrl}/${runId}/stop`, {});
  }

  /** Turns the automatic (quarterly) sync on or off. Turning it off does not stop a sync that is already running. */
  setAutoSync(enabled: boolean): Observable<ApiResponse<{ enabled: boolean; changed: boolean }>> {
    return this.http.post<ApiResponse<{ enabled: boolean; changed: boolean }>>(`${this.baseUrl}/auto-sync`, { enabled });
  }
}
