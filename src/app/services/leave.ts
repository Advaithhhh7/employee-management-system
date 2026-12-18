
import { Injectable } from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class LeaveService {

  private apiUrl = 'http://localhost:3000/api/leaves';

  constructor(private http: HttpClient) {}

  // Submit leave request
  submitLeave(data: any): Observable<any> {
    return this.http.post(this.apiUrl, data);
  }

  // Employee leave history with pagination
  getMyLeaves(
    page?: number,
    limit?: number
  ): Observable<any> {

    if (page === undefined && limit === undefined) {
      return this.http.get(`${this.apiUrl}/my-leaves`);
    }

    const params = new HttpParams()
      .set('page', String(page ?? 1))
      .set('limit', String(limit ?? 5));

    return this.http.get(
      `${this.apiUrl}/my-leaves`,
      { params }
    );
  }

  // HR leave requests with search, filters and pagination
  getAllLeaves(
    page?: number,
    limit?: number,
    search: string = '',
    status: string = '',
    leaveType: string = ''
  ): Observable<any> {

    if (
      page === undefined &&
      limit === undefined &&
      !search &&
      !status &&
      !leaveType
    ) {
      return this.http.get(this.apiUrl);
    }

    let params = new HttpParams()
      .set('page', String(page ?? 1))
      .set('limit', String(limit ?? 5));

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    if (status) {
      params = params.set('status', status);
    }

    if (leaveType) {
      params = params.set('leaveType', leaveType);
    }

    return this.http.get(this.apiUrl, { params });
  }

  // Approve or reject leave
  updateLeaveStatus(
    id: number,
    status: 'Approved' | 'Rejected'
  ): Observable<any> {

    return this.http.patch(
      `${this.apiUrl}/${id}/status`,
      { status }
    );
  }
}
