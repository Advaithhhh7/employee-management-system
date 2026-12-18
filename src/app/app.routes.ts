
import { Routes } from '@angular/router';

import { Login } from './auth/login/login';
import { Register } from './auth/register/register';
import { ForgotPassword } from './auth/forgot-password/forgot-password';
import { ResetPassword } from './auth/reset-password/reset-password';

import { EmployeeDashboard } from './employee-dashboard/employee-dashboard';
import { Attendance } from './employee-dashboard/attendance/attendance';
import { Profile } from './employee-dashboard/profile/profile';
import { Leaves } from './employee-dashboard/leaves/leaves';

import { HrDashboard } from './hr-dashboard/hr-dashboard';
import { EmployeeManagement } from './hr-dashboard/employee-management/employee-management';
import { LeaveApprovals } from './hr-dashboard/leave-approvals/leave-approvals';

import { AuthGuard } from './guards/auth-guard';
import { roleGuard } from './guards/role-guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    component: Login
  },
  {
    path: 'register',
    component: Register
  },
  {
    path: 'forgot-password',
    component: ForgotPassword
  },
  {
    path: 'reset-password',
    component: ResetPassword
  },
  {
    path: 'employee-dashboard',
    component: EmployeeDashboard,
    canActivate: [AuthGuard, roleGuard],
    data: { role: 'Employee' },
    children: [
      {
        path: 'attendance',
        component: Attendance
      },
      {
        path: 'leaves',
        component: Leaves
      },
      {
        path: 'profile',
        component: Profile
      }
    ]
  },
  {
    path: 'hr-dashboard',
    component: HrDashboard,
    canActivate: [AuthGuard, roleGuard],
    data: { role: 'HR' },
    children: [
      {
        path: 'employees',
        component: EmployeeManagement
      },
      {
        path: 'leaves',
        component: LeaveApprovals
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
