import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LeaveService } from '../../services/leave';
import { Subject } from 'rxjs';
import { finalize, timeout, takeUntil } from 'rxjs/operators';

interface LeaveRequest {
  id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  applied_at: string;
}

interface PaginatedLeaveResponse {
  data: LeaveRequest[];

  pagination: {
    currentPage: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };

  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  };
}

@Component({
  selector: 'app-leaves',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './leaves.html',
  styleUrl: './leaves.css'
})
export class Leaves implements OnInit, OnDestroy {

  leaveType = '';
  startDate = '';
  endDate = '';
  reason = '';

  successMessage = '';
  errorMessage = '';
  historyErrorMessage = '';

  loading = false;
  submitting = false;

  leaveRequests: LeaveRequest[] = [];

  // Pagination variables
  currentPage = 1;
  pageSize = 5;
  totalRecords = 0;
  totalPages = 1;

  pageSizeOptions = [5, 10, 20];

  // Overall summary counts
  summary = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0
  };

  private destroy$ = new Subject<void>();
  private destroyed = false;

  constructor(
    private leaveService: LeaveService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadMyLeaves();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.destroy$.next();
    this.destroy$.complete();
  }

  // Overall pending request count
  get pendingCount(): number {
    return this.summary.pending;
  }

  // First displayed record number
  get startRecord(): number {

    if (
      this.totalRecords === 0 ||
      this.leaveRequests.length === 0
    ) {
      return 0;
    }

    return (this.currentPage - 1) * this.pageSize + 1;
  }

  // Last displayed record number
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

  // Generate visible page numbers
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

  // Load paginated leave history
  loadMyLeaves(
    page: number = this.currentPage,
    limit: number = this.pageSize
  ): void {

    if (this.loading || this.destroyed) {
      return;
    }

    this.loading = true;
    this.historyErrorMessage = '';

    this.cdr.detectChanges();

    this.leaveService.getMyLeaves(page, limit)
      .pipe(
        timeout(15000),
        takeUntil(this.destroy$),
        finalize(() => {

          this.loading = false;

          if (!this.destroyed) {
            this.cdr.detectChanges();
          }

        })
      )
      .subscribe({

        next: (response: PaginatedLeaveResponse) => {

          // Update current page records
          this.leaveRequests = response.data || [];

          // Update pagination details
          this.currentPage =
            response.pagination.currentPage;

          this.pageSize =
            response.pagination.pageSize;

          this.totalRecords =
            response.pagination.totalRecords;

          this.totalPages =
            response.pagination.totalPages;

          // Update overall summary
          this.summary = response.summary;

          console.log(
            'Employee Leave Requests:',
            this.leaveRequests
          );

          console.log(
            'Current Page:',
            this.currentPage
          );

          console.log(
            'Total Records:',
            this.totalRecords
          );

          console.log(
            'Total Pages:',
            this.totalPages
          );

          this.cdr.detectChanges();
        },

        error: (error: any) => {

          console.error(
            'Load leave requests error:',
            error
          );

          this.historyErrorMessage =
            error.error?.message ||
            'Unable to load leave history.';

          this.cdr.detectChanges();
        }

      });
  }

  // Navigate to selected page
  goToPage(page: number): void {

    if (
      page < 1 ||
      page > this.totalPages ||
      page === this.currentPage ||
      this.loading ||
      this.submitting
    ) {
      return;
    }

    this.loadMyLeaves(page, this.pageSize);
  }

  // Previous page
  previousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  // Next page
  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  // Change rows per page
  changePageSize(event: Event): void {

    if (this.loading || this.submitting) {
      return;
    }

    const select =
      event.target as HTMLSelectElement;

    const size = Number(select.value);

    if (!this.pageSizeOptions.includes(size)) {
      return;
    }

    // Return to first page when page size changes
    this.loadMyLeaves(1, size);
  }

  // Track leave records by ID
  trackByLeaveId(
    index: number,
    leave: LeaveRequest
  ): number {
    return leave.id;
  }

  // Submit leave request
  submitLeave(): void {

    if (this.submitting || this.loading) {
      return;
    }

    this.successMessage = '';
    this.errorMessage = '';

    // Required field validation
    if (
      !this.leaveType ||
      !this.startDate ||
      !this.endDate ||
      !this.reason.trim()
    ) {
      this.errorMessage =
        'Please fill in all fields.';

      return;
    }

    const today = new Date();

    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0')
    ].join('-');

    // Past date validation
    if (this.startDate < todayString) {

      this.errorMessage =
        'Start date cannot be in the past.';

      return;
    }

    // End date validation
    if (this.endDate < this.startDate) {

      this.errorMessage =
        'End date cannot be before start date.';

      return;
    }

    // Overlapping leave validation is now
    // handled by the backend across all records.

    this.submitting = true;

    this.cdr.detectChanges();

    const requestData = {
      leaveType: this.leaveType,
      startDate: this.startDate,
      endDate: this.endDate,
      reason: this.reason.trim()
    };

    console.log(
      'Submitting leave:',
      requestData
    );

    this.leaveService.submitLeave(requestData)
      .pipe(
        timeout(15000),
        takeUntil(this.destroy$),
        finalize(() => {

          this.submitting = false;

          if (!this.destroyed) {
            this.cdr.detectChanges();
          }

        })
      )
      .subscribe({

        next: (response: any) => {

          console.log(
            'Leave submitted:',
            response
          );

          this.successMessage =
            response?.message ||
            'Leave request submitted successfully!';

          // Clear form
          this.leaveType = '';
          this.startDate = '';
          this.endDate = '';
          this.reason = '';

          this.cdr.detectChanges();

          // Return to first page to display new request
          this.loadMyLeaves(1, this.pageSize);
        },

        error: (error: any) => {

          console.error(
            'Submit leave error:',
            error
          );

          if (error.name === 'TimeoutError') {

            this.errorMessage =
              'Server response timed out. Check your leave history before submitting again.';

            // Check whether server saved the request
            this.loadMyLeaves(1, this.pageSize);

          } else {

            // Display backend validation errors,
            // including overlapping leave dates
            this.errorMessage =
              error.error?.message ||
              'Failed to submit leave request.';

          }

          this.cdr.detectChanges();
        }

      });
  }
}