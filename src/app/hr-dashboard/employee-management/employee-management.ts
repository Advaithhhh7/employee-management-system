
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EmployeeService } from '../../services/employee';

@Component({
  selector: 'app-employee-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './employee-management.html',
  styleUrl: './employee-management.css'
})
export class EmployeeManagement implements OnInit {

  employees: any[] = [];
  loading = false;
  saving = false;
  errorMessage = '';

  employee = {
    name: '',
    email: '',
    department: '',
    salary: 0
  };

  editingId: number | null = null;

  constructor(private employeeService: EmployeeService) {}

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    this.loading = true;

    this.employeeService.getEmployees().subscribe({
      next: (response: any) => {
        this.employees = Array.isArray(response)
          ? response
          : response.employees || [];
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Unable to load employees.';
        this.loading = false;
      }
    });
  }

  saveEmployee(): void {
    if (this.saving) return;

    this.saving = true;

    const request = this.editingId === null
      ? this.employeeService.addEmployee(this.employee)
      : this.employeeService.updateEmployee(this.editingId, this.employee);

    request.subscribe({
      next: () => {
        this.saving = false;
        this.resetForm();
        this.loadEmployees();
        alert('Employee saved successfully!');
      },
      error: (error: any) => {
        this.saving = false;
        alert(error.error?.message || 'Failed to save employee');
      }
    });
  }

  editEmployee(emp: any): void {
    this.editingId = emp.id;
    this.employee = {
      name: emp.name,
      email: emp.email,
      department: emp.department,
      salary: emp.salary
    };
  }

  deleteEmployee(id: number): void {
    if (!confirm('Are you sure you want to delete this employee?')) return;

    this.employeeService.deleteEmployee(id).subscribe({
      next: () => {
        this.loadEmployees();
        alert('Employee deleted successfully!');
      },
      error: (error: any) => {
        alert(error.error?.message || 'Failed to delete employee');
      }
    });
  }

  changeEmployeeStatus(emp: any, event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    const newStatus = selectElement.value;

    this.employeeService.updateEmployeeStatus(emp.id, newStatus).subscribe({
      next: () => this.loadEmployees(),
      error: () => {
        selectElement.value = emp.status || 'Active';
        alert('Failed to update employee status');
      }
    });
  }

  trackEmployee(index: number, emp: any): number {
    return emp.id;
  }

  resetForm(): void {
    this.employee = {
      name: '',
      email: '',
      department: '',
      salary: 0
    };
    this.editingId = null;
  }
}
