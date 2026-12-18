
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';

import { EmployeeService } from '../services/employee';
import { Sidebar } from './sidebar/sidebar';

@Component({
  selector: 'app-hr-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    Sidebar
  ],
  templateUrl: './hr-dashboard.html',
  styleUrl: './hr-dashboard.css'
})
export class HrDashboard implements OnInit {

  totalEmployees = 0;
  activeEmployees = 0;
  inactiveEmployees = 0;
  pendingLeaves = 0;

  loading = true;
  errorMessage = '';

  constructor(
    public router: Router,
    private employeeService: EmployeeService
  ) {}

  ngOnInit(): void {
    this.loadDashboardStats();
  }

  loadDashboardStats(): void {
    this.employeeService.getEmployees().subscribe({
      next: (response: any) => {

        const employees = Array.isArray(response)
          ? response
          : response.employees || [];

        this.totalEmployees = employees.length;

        this.activeEmployees = employees.filter(
          (employee: any) =>
            employee.status?.toLowerCase() === 'active'
        ).length;

        this.inactiveEmployees = employees.filter(
          (employee: any) =>
            employee.status?.toLowerCase() === 'inactive'
        ).length;

        this.loading = false;

        console.log('HR Dashboard Statistics:', {
          total: this.totalEmployees,
          active: this.activeEmployees,
          inactive: this.inactiveEmployees
        });
      },

      error: (error: any) => {
        console.error('Dashboard statistics error:', error);
        this.errorMessage = 'Unable to load employee statistics.';
        this.loading = false;
      }
    });
  }
}
