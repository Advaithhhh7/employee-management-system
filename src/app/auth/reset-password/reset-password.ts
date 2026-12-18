import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-reset-password',
  imports: [FormsModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css'
})
export class ResetPassword {
  password = '';
  token = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
  }

  resetPassword(): void {
    const data = {
      token: this.token,
      password: this.password
    };

    this.authService.resetPassword(data).subscribe({
      next: (response) => {
        alert(response.message || 'Password reset successful!');
        this.router.navigate(['/login']);
      },
      error: (error) => {
        alert(error.error.message || 'Password reset failed');
      }
    });
  }
}