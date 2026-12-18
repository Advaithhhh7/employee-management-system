
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2');
require('dotenv').config();

const authenticateToken = require('./middleware/authMiddleware');
const authRoutes = require('./routes/authRoutes');
const leaveRoutes = require('./routes/leaveRoutes');

const app = express();

app.use(cors());
app.use(express.json());

// MySQL connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const db = pool.promise();

// Authentication routes
app.use('/api/auth', authRoutes(db));
app.use('/api/leaves', leaveRoutes(db, authenticateToken));

// Validate employee input
function validateEmployee(data) {
  const { name, email, department, salary } = data;

  if (
    typeof name !== 'string' || !name.trim() ||
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof department !== 'string' || !department.trim() ||
    salary === '' ||
    salary === null ||
    salary === undefined ||
    !Number.isFinite(Number(salary)) ||
    Number(salary) <= 0
  ) {
    return 'Provide a valid name, email, department and salary greater than zero.';
  }

  return null;
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ message: 'Employee API is running' });
});

// GET: Retrieve logged-in employee's own profile
// IMPORTANT: Keep this route BEFORE /api/employees/:id
app.get('/api/employees/my-profile', authenticateToken, async (req, res) => {
  try {
    const email = req.user.email;

    const [rows] = await db.execute(
      `SELECT id, name, email, department, salary, status, created_at, updated_at
       FROM employees
       WHERE email = ?`,
      [email]
    );

    if (!rows.length) {
      return res.status(404).json({
        message: 'No employee profile found for this account'
      });
    }

    res.json({
      message: 'Employee profile retrieved successfully',
      employee: rows[0]
    });

  } catch (error) {
    console.error('Fetch my profile error:', error.message);

    res.status(500).json({
      message: 'Failed to retrieve your profile'
    });
  }
});

// GET: Retrieve all employees
app.get('/api/employees', authenticateToken, async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const department = String(req.query.department || '').trim();

    let sql = `
      SELECT id, name, email, department, salary, status, created_at, updated_at
      FROM employees
      WHERE 1 = 1
    `;

    const params = [];

    if (search) {
      sql += ' AND name LIKE ?';
      params.push(`%${search}%`);
    }

    if (department) {
      sql += ' AND department = ?';
      params.push(department);
    }

    sql += ' ORDER BY id DESC';

    const [employees] = await db.execute(sql, params);

    res.json(employees);

  } catch (error) {
    console.error('Fetch employees error:', error.message);

    res.status(500).json({
      message: 'Failed to retrieve employees'
    });
  }
});

// GET: Retrieve one employee
app.get('/api/employees/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: 'Invalid employee ID'
      });
    }

    const [rows] = await db.execute(
      'SELECT * FROM employees WHERE id = ?',
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        message: 'Employee not found'
      });
    }

    res.json(rows[0]);

  } catch (error) {
    console.error('Fetch employee error:', error.message);

    res.status(500).json({
      message: 'Failed to retrieve employee'
    });
  }
});

// POST: Create employee - default Active
app.post('/api/employees', authenticateToken, async (req, res) => {
  const validationError = validateEmployee(req.body);

  if (validationError) {
    return res.status(400).json({
      message: validationError
    });
  }

  try {
    const { name, email, department, salary } = req.body;

    const [result] = await db.execute(
      `INSERT INTO employees (name, email, department, salary, status)
       VALUES (?, ?, ?, ?, ?)`,
      [
        name.trim(),
        email.trim(),
        department.trim(),
        Number(salary),
        'Active'
      ]
    );

    const [rows] = await db.execute(
      'SELECT * FROM employees WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json(rows[0]);

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'An employee with this email already exists'
      });
    }

    console.error('Create employee error:', error.message);

    res.status(500).json({
      message: 'Failed to create employee'
    });
  }
});

// PUT: Update employee details
app.put('/api/employees/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  const validationError = validateEmployee(req.body);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: 'Invalid employee ID'
    });
  }

  if (validationError) {
    return res.status(400).json({
      message: validationError
    });
  }

  try {
    const { name, email, department, salary } = req.body;

    const [result] = await db.execute(
      `UPDATE employees
       SET name = ?, email = ?, department = ?, salary = ?
       WHERE id = ?`,
      [
        name.trim(),
        email.trim(),
        department.trim(),
        Number(salary),
        id
      ]
    );

    if (result.affectedRows === 0) {
      const [existing] = await db.execute(
        'SELECT id FROM employees WHERE id = ?',
        [id]
      );

      if (!existing.length) {
        return res.status(404).json({
          message: 'Employee not found'
        });
      }
    }

    const [rows] = await db.execute(
      'SELECT * FROM employees WHERE id = ?',
      [id]
    );

    res.json(rows[0]);

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'An employee with this email already exists'
      });
    }

    console.error('Update employee error:', error.message);

    res.status(500).json({
      message: 'Failed to update employee'
    });
  }
});

// PATCH: Update employee Active / Inactive status
app.patch('/api/employees/:id/status', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: 'Invalid employee ID'
      });
    }

    if (!['Active', 'Inactive'].includes(status)) {
      return res.status(400).json({
        message: 'Status must be Active or Inactive'
      });
    }

    const [result] = await db.execute(
      'UPDATE employees SET status = ? WHERE id = ?',
      [status, id]
    );

    if (result.affectedRows === 0) {
      const [existing] = await db.execute(
        'SELECT id FROM employees WHERE id = ?',
        [id]
      );

      if (!existing.length) {
        return res.status(404).json({
          message: 'Employee not found'
        });
      }
    }

    const [rows] = await db.execute(
      `SELECT id, name, email, department, salary, status
       FROM employees WHERE id = ?`,
      [id]
    );

    res.json({
      message: 'Employee status updated successfully',
      employee: rows[0]
    });

  } catch (error) {
    console.error('Update employee status error:', error.message);

    res.status(500).json({
      message: 'Failed to update employee status'
    });
  }
});

// DELETE: Remove employee
app.delete('/api/employees/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: 'Invalid employee ID'
      });
    }

    const [result] = await db.execute(
      'DELETE FROM employees WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: 'Employee not found'
      });
    }

    res.json({
      message: 'Employee deleted successfully'
    });

  } catch (error) {
    console.error('Delete employee error:', error.message);

    res.status(500).json({
      message: 'Failed to delete employee'
    });
  }
});

// Start server after database connection
const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await db.query('SELECT 1');

    console.log('MySQL database connected successfully');

    app.listen(PORT, () => {
      console.log(`Employee API running at http://localhost:${PORT}`);
    });

  } catch (error) {
    console.error('MySQL connection failed:', error.message);
    await pool.end();
    process.exitCode = 1;
  }
}

startServer();
