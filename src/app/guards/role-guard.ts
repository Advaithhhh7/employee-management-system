
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

export const roleGuard: CanActivateFn = (route) => {

  const authService = inject(AuthService);
  const router = inject(Router);

  // Get required role from route configuration
  const requiredRole = route.data['role'];

  // Check authentication
  if (!authService.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }

  // Get logged-in user's role
  const currentRole = authService.getRole();

  // Allow access if role matches
  if (currentRole === requiredRole) {
    return true;
  }

  // Redirect to correct dashboard
  if (currentRole === 'HR') {
    return router.createUrlTree(['/hr-dashboard']);
  }

  if (currentRole === 'Employee') {
    return router.createUrlTree(['/employee-dashboard']);
  }

  // Invalid role
  authService.logout();
  return router.createUrlTree(['/login']);
};
