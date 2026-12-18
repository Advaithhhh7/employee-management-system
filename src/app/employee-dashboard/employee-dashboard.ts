
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';

import { EmployeeService } from '../services/employee';
import { Sidebar } from './sidebar/sidebar';

@Component({
  selector: 'app-employee-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    Sidebar
  ],
  templateUrl: './employee-dashboard.html',
  styleUrl: './employee-dashboard.css'
})
export class EmployeeDashboard implements OnInit {

  employee: any = null;
  loading = true;
  errorMessage = '';

  constructor(
    public router: Router,
    private employeeService: EmployeeService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadMyProfile();
  }

  loadMyProfile(): void {
    this.loading = true;
    this.errorMessage = '';

    this.employeeService.getMyProfile().subscribe({
      next: (response: any) => {
        this.employee = response.employee;
        this.loading = false;
        this.cdr.detectChanges();

        console.log('Employee profile loaded:', this.employee);
      },
      error: (error: any) => {
        console.error('Profile loading error:', error);

        this.errorMessage =
          error.error?.message || 'Unable to load your profile.';

        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }
}
