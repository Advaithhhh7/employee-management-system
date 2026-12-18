
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LeaveService } from '../../services/leave';

import {
  Subject,
  Subscription,
  debounceTime,
  takeUntil,
  timeout
} from 'rxjs';

interface LeaveRequest {
  id: number;
  employeeName: string;
  email: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

@Component({
  selector: 'app-leave-approvals',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './leave-approvals.html',
  styleUrl: './leave-approvals.css'
})
export class LeaveApprovals implements OnInit, OnDestroy {

  leaveRequests: LeaveRequest[] = [];

  // Separate loading states
  loading = true;
  isRefreshing = false;
  searchPending = false;

  private hasLoaded = false;

  updatingId: number | null = null;

  errorMessage = '';
  successMessage = '';

  // Search and filters
  searchTerm = '';
  selectedStatus = '';
  selectedLeaveType = '';

  statusOptions = [
    'Pending',
    'Approved',
    'Rejected'
  ];

  leaveTypeOptions = [
    'Casual Leave',
    'Sick Leave',
    'Earned Leave'
  ];

  // Pagination
  currentPage = 1;
  pageSize = 5;
  totalRecords = 0;
  totalPages = 1;

  pageSizeOptions = [5, 10, 20];

  // Summary counts
  summary = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0
  };

  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  private loadSubscription?: Subscription;
  private requestVersion = 0;

  constructor(
    private leaveService: LeaveService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {

    this.searchSubject
      .pipe(
        debounceTime(300),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {

        if (this.searchPending) {
          this.loadLeaveRequests(1, this.pageSize);
        }

      });

    this.loadLeaveRequests();
  }

  ngOnDestroy(): void {

    this.destroy$.next();
    this.destroy$.complete();

    this.searchSubject.complete();
    this.loadSubscription?.unsubscribe();
  }

  // Combined loading state
  get isBusy(): boolean {
    return (
      this.loading ||
      this.isRefreshing ||
      this.searchPending
    );
  }

  // ========================================
  // SEARCH AND FILTERS
  // ========================================

  onSearchChange(value: string): void {

    if (this.updatingId !== null) {
      return;
    }

    this.searchTerm = value;

    // Cancel outdated requests
    this.loadSubscription?.unsubscribe();
    this.requestVersion++;

    this.searchPending = true;
    this.isRefreshing = this.hasLoaded;

    this.errorMessage = '';
    this.successMessage = '';

    // Wait before calling the API
    this.searchSubject.next(value);
  }

  onStatusChange(value: string): void {

    if (this.updatingId !== null) {
      return;
    }

    this.selectedStatus = value;
    this.successMessage = '';

    this.loadLeaveRequests(1, this.pageSize);
  }

  onLeaveTypeChange(value: string): void {

    if (this.updatingId !== null) {
      return;
    }

    this.selectedLeaveType = value;
    this.successMessage = '';

    this.loadLeaveRequests(1, this.pageSize);
  }

  get hasActiveFilters(): boolean {

    return Boolean(
      this.searchTerm.trim() ||
      this.selectedStatus ||
      this.selectedLeaveType
    );
  }

  clearFilters(): void {

    if (this.updatingId !== null) {
      return;
    }

    this.searchTerm = '';
    this.selectedStatus = '';
    this.selectedLeaveType = '';

    this.successMessage = '';

    this.loadLeaveRequests(1, this.pageSize);
  }

  // ========================================
  // LOAD LEAVE REQUESTS
  // ========================================

  loadLeaveRequests(
    page: number = this.currentPage,
    limit: number = this.pageSize
  ): void {

    if (this.updatingId !== null) {
      return;
    }

    this.loadSubscription?.unsubscribe();

    const version = ++this.requestVersion;

    this.searchPending = false;

    // Only show full loading on initial load
    this.loading = !this.hasLoaded;

    // Keep existing records during refresh
    this.isRefreshing = this.hasLoaded;

    this.errorMessage = '';

    this.cdr.detectChanges();

    this.loadSubscription = this.leaveService
      .getAllLeaves(
        page,
        limit,
        this.searchTerm,
        this.selectedStatus,
        this.selectedLeaveType
      )
      .pipe(
        timeout(15000),
        takeUntil(this.destroy$)
      )
      .subscribe({

        next: (response: any) => {

          if (version !== this.requestVersion) {
            return;
          }

          // Replace records only after response arrives
          this.leaveRequests = (response.data || []).map(
            (leave: any) => ({
              id: leave.id,
              employeeName: leave.employee_name,
              email: leave.email,
              leaveType: leave.leave_type,
              startDate: leave.start_date,
              endDate: leave.end_date,
              reason: leave.reason,
              status: leave.status
            })
          );

          this.currentPage =
            response.pagination.currentPage;

          this.pageSize =
            response.pagination.pageSize;

          this.totalRecords =
            response.pagination.totalRecords;

          this.totalPages =
            response.pagination.totalPages;

          this.summary = response.summary;

          this.hasLoaded = true;

          this.loading = false;
          this.isRefreshing = false;
          this.searchPending = false;

          this.cdr.detectChanges();
        },

        error: (error: any) => {

          if (version !== this.requestVersion) {
            return;
          }

          console.error(
            'Load leave requests error:',
            error
          );

          this.errorMessage =
            error.error?.message ||
            'Unable to refresh leave requests. Please try again.';

          // Preserve previous records on failure
          this.loading = false;
          this.isRefreshing = false;
          this.searchPending = false;

          this.cdr.detectChanges();
        }
      });
  }

  // ========================================
  // SUMMARY COUNTS
  // ========================================

  getCount(status: string): number {

    switch (status) {

      case 'Pending':
        return this.summary.pending;

      case 'Approved':
        return this.summary.approved;

      case 'Rejected':
        return this.summary.rejected;

      default:
        return 0;
    }
  }

  // ========================================
  // PAGINATION
  // ========================================

  get startRecord(): number {

    if (
      this.totalRecords === 0 ||
      this.leaveRequests.length === 0
    ) {
      return 0;
    }

    return (this.currentPage - 1) * this.pageSize + 1;
  }

  get endRecord(): number {

    if (this.leaveRequests.length === 0) {
      return 0;
    }

    return Math.min(
      (this.currentPage - 1) * this.pageSize +
        this.leaveRequests.length,
      this.totalRecords
    );
  }

  get pageNumbers(): number[] {

    const maxVisiblePages = 5;

    let start = Math.max(
      1,
      this.currentPage - 2
    );

    const end = Math.min(
      this.totalPages,
      start + maxVisiblePages - 1
    );

    start = Math.max(
      1,
      end - maxVisiblePages + 1
    );

    const pages: number[] = [];

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    return pages;
  }

  goToPage(page: number): void {

    if (
      page < 1 ||
      page > this.totalPages ||
      page === this.currentPage ||
      this.isBusy ||
      this.errorMessage ||
      this.updatingId !== null
    ) {
      return;
    }

    this.loadLeaveRequests(page, this.pageSize);
  }

  previousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  changePageSize(event: Event): void {

    const select = event.target as HTMLSelectElement;
    const size = Number(select.value);

    // Keep displayed size consistent until response
    select.value = String(this.pageSize);

    if (
      this.isBusy ||
      this.errorMessage ||
      this.updatingId !== null
    ) {
      return;
    }

    if (!this.pageSizeOptions.includes(size)) {
      return;
    }

    this.loadLeaveRequests(1, size);
  }

  trackByLeaveId(
    index: number,
    leave: LeaveRequest
  ): number {

    return leave.id;
  }

  // ========================================
  // APPROVE OR REJECT LEAVE
  // ========================================

  updateStatus(
    id: number,
    status: 'Approved' | 'Rejected'
  ): void {

    if (
      this.updatingId !== null ||
      this.isBusy ||
      this.errorMessage
    ) {
      return;
    }

    this.successMessage = '';
    this.errorMessage = '';

    this.updatingId = id;

    this.cdr.detectChanges();

    this.leaveService.updateLeaveStatus(id, status)
      .pipe(
        timeout(15000),
        takeUntil(this.destroy$)
      )
      .subscribe({

        next: (response: any) => {

          this.successMessage = response.message;
          this.updatingId = null;

          this.loadLeaveRequests(
            this.currentPage,
            this.pageSize
          );
        },

        error: (error: any) => {

          console.error(
            'Update leave status error:',
            error
          );

          this.errorMessage =
            error.error?.message ||
            'Unable to confirm status update. Refresh and try again.';

          this.updatingId = null;

          this.cdr.detectChanges();
        }
      });
  }
}
