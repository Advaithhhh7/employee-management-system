
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {

  email = '';
  password = '';
  loading = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  login(): void {

    if (this.loading) return;

    this.loading = true;
    this.errorMessage = '';

    this.authService.login({
      email: this.email,
      password: this.password
    }).subscribe({

      next: async (response) => {

        const user = response.user;

        // Check user role
        if (user.role !== 'HR' && user.role !== 'Employee') {
          this.errorMessage = 'Invalid user role.';
          this.loading = false;
          return;
        }

        // Store authentication data
        this.authService.saveToken(response.token);
        this.authService.saveUser(user);

        // Redirect based on role
        const dashboard =
          user.role === 'HR'
            ? '/hr-dashboard'
            : '/employee-dashboard';

        try {
          const success =
            await this.router.navigateByUrl(dashboard);

          if (!success) {
            this.errorMessage = 'Dashboard navigation failed.';
          }

        } catch (error) {
          console.error('Navigation error:', error);
          this.errorMessage = 'Unable to open dashboard.';
        }

        this.loading = false;
      },

      error: (error) => {
        this.errorMessage =
          error.error?.message || 'Invalid email or password.';

        this.loading = false;
      }

    });
  }
}
