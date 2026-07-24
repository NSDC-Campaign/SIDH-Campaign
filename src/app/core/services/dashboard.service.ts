import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.models';
import {
  CampaignStatistics,
  DashboardSummary,
  FormStatistics,
  IvrsStatistics,
  RecentActivity,
  SmsStatistics,
  TopCampaign,
  WhatsAppStatistics,
} from '../models/dashboard.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/dashboard`;

  getSummary(): Observable<ApiResponse<DashboardSummary>> {
    return this.http.get<ApiResponse<DashboardSummary>>(`${this.baseUrl}/summary`);
  }

  getCampaignStatistics(): Observable<ApiResponse<CampaignStatistics>> {
    return this.http.get<ApiResponse<CampaignStatistics>>(`${this.baseUrl}/campaign-statistics`);
  }

  getSmsStatistics(): Observable<ApiResponse<SmsStatistics>> {
    return this.http.get<ApiResponse<SmsStatistics>>(`${this.baseUrl}/sms-statistics`);
  }

  getWhatsAppStatistics(): Observable<ApiResponse<WhatsAppStatistics>> {
    return this.http.get<ApiResponse<WhatsAppStatistics>>(`${this.baseUrl}/whatsapp-statistics`);
  }

  getIvrsStatistics(): Observable<ApiResponse<IvrsStatistics>> {
    return this.http.get<ApiResponse<IvrsStatistics>>(`${this.baseUrl}/ivrs-statistics`);
  }

  getFormStatistics(): Observable<ApiResponse<FormStatistics>> {
    return this.http.get<ApiResponse<FormStatistics>>(`${this.baseUrl}/form-statistics`);
  }

  getRecentActivities(count = 20): Observable<ApiResponse<RecentActivity[]>> {
    const params = new HttpParams().set('count', count);
    return this.http.get<ApiResponse<RecentActivity[]>>(`${this.baseUrl}/recent-activities`, { params });
  }

  getTopCampaigns(count = 5): Observable<ApiResponse<TopCampaign[]>> {
    const params = new HttpParams().set('count', count);
    return this.http.get<ApiResponse<TopCampaign[]>>(`${this.baseUrl}/top-campaigns`, { params });
  }
}
