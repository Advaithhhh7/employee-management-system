import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css'
})
export class ForgotPassword {
  email = '';

  constructor(private authService: AuthService) {}

  forgotPassword(): void {
    this.authService.forgotPassword({ email: this.email }).subscribe({
      next: (response) => {
        alert(response.message || 'Password reset link sent!');
      },
      error: (error) => {
        alert(error.error.message || 'Failed to send reset link');
      }
    });
  }
}