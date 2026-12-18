
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

module.exports = (db) => {
  const router = express.Router();

  // EMAIL TRANSPORTER
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: Number(process.env.EMAIL_PORT || 587),
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: (process.env.EMAIL_PASS || '').replace(/\s/g, '')
    },
    logger: false,
    debug: false
  });

  // VERIFY SMTP CONNECTION
  transporter.verify((error, success) => {
    if (error) {
      console.error('SMTP verification failed:', error.message);
    } else {
      console.log('SMTP server is ready to send emails');
    }
  });

  // REGISTER
  router.post('/register', async (req, res) => {
    try {
      const { name, email, password } = req.body;

      if (!name?.trim() || !email?.trim() || !password) {
        return res.status(400).json({
          message: 'Name, email and password are required'
        });
      }

      if (password.length < 8) {
        return res.status(400).json({
          message: 'Password must be at least 8 characters'
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const passwordHash = await bcrypt.hash(password, 12);

      const [result] = await db.execute(
        'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
        [name.trim(), normalizedEmail, passwordHash]
      );

      res.status(201).json({
        message: 'Account created successfully',
        user: {
          id: result.insertId,
          name: name.trim(),
          email: normalizedEmail,
          role: 'Employee'
        }
      });

    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          message: 'Email is already registered'
        });
      }

      console.error('Register error:', error);
      res.status(500).json({ message: 'Registration failed' });
    }
  });

  // LOGIN WITH ROLE-BASED JWT
  router.post('/login', async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email?.trim() || !password) {
        return res.status(400).json({
          message: 'Email and password are required'
        });
      }

      const [rows] = await db.execute(
        'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
        [email.trim().toLowerCase()]
      );

      if (
        !rows.length ||
        !(await bcrypt.compare(password, rows[0].password_hash))
      ) {
        return res.status(401).json({
          message: 'Invalid email or password'
        });
      }

      const user = rows[0];

      // JWT contains ID, email and role
      const token = jwt.sign(
        {
          id: user.id,
          email: user.email,
          role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      res.json({
        message: 'Login successful',
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ message: 'Login failed' });
    }
  });

  // FORGOT PASSWORD
  router.post('/forgot-password', async (req, res) => {
    try {
      const { email } = req.body;

      if (!email?.trim()) {
        return res.status(400).json({
          message: 'Email is required'
        });
      }

      const [rows] = await db.execute(
        'SELECT id, name, email FROM users WHERE email = ?',
        [email.trim().toLowerCase()]
      );

      if (!rows.length) {
        return res.json({
          message: 'If the account exists, a reset email will be sent'
        });
      }

      const user = rows[0];

      const resetToken = crypto.randomBytes(32).toString('hex');

      const tokenHash = crypto
        .createHash('sha256')
        .update(resetToken)
        .digest('hex');

      const expires = new Date(Date.now() + 15 * 60 * 1000);

      await db.execute(
        `UPDATE users
         SET reset_token_hash = ?, reset_token_expires = ?
         WHERE id = ?`,
        [tokenHash, expires, user.id]
      );

      const resetLink =
        `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

      // SEND RESET EMAIL
      const mailInfo = await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: user.email,
        subject: 'Employee Management - Password Reset',
        text: `Hello ${user.name},

Reset your password using this link (valid for 15 minutes):
${resetLink}

If you did not request this, ignore this email.`
      });

      console.log('Password reset email accepted:', mailInfo.accepted);
      console.log('Password reset email rejected:', mailInfo.rejected);
      console.log('SMTP response:', mailInfo.response);

      res.json({
        message: 'If the account exists, a reset email will be sent'
      });

    } catch (error) {
      console.error('Forgot password error:', error);

      res.status(500).json({
        message: 'Could not send reset email',
        error: error.message
      });
    }
  });

  // RESET PASSWORD
  router.post('/reset-password', async (req, res) => {
    try {
      const { token, password } = req.body;

      if (!token || !password) {
        return res.status(400).json({
          message: 'Token and new password are required'
        });
      }

      if (password.length < 8) {
        return res.status(400).json({
          message: 'Password must be at least 8 characters'
        });
      }

      const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

      const [rows] = await db.execute(
        `SELECT id FROM users
         WHERE reset_token_hash = ?
         AND reset_token_expires > NOW()`,
        [tokenHash]
      );

      if (!rows.length) {
        return res.status(400).json({
          message: 'Reset token is invalid or expired'
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      await db.execute(
        `UPDATE users
         SET password_hash = ?,
             reset_token_hash = NULL,
             reset_token_expires = NULL
         WHERE id = ?`,
        [passwordHash, rows[0].id]
      );

      res.json({
        message: 'Password reset successfully'
      });

    } catch (error) {
      console.error('Reset password error:', error);

      res.status(500).json({
        message: 'Password reset failed',
        error: error.message
      });
    }
  });

  return router;
};
