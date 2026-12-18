
const express = require('express');

module.exports = (db, authenticateToken) => {
  const router = express.Router();

  // ========================================
  // HR AUTHORIZATION
  // ========================================

  const authorizeHR = (req, res, next) => {
    if (req.user.role !== 'HR') {
      return res.status(403).json({
        message: 'Access denied. HR authorization required.'
      });
    }

    next();
  };

  // ========================================
  // PAGINATION VALIDATION
  // ========================================

  const getPagination = (req) => {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 5);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 2147483647 ||
      ![5, 10, 20].includes(limit)
    ) {
      return null;
    }

    return { page, limit };
  };

  const wantsPagination = (req) =>
    req.query.page !== undefined ||
    req.query.limit !== undefined;

  // ========================================
  // DATE VALIDATION
  // ========================================

  const validDate = (value) => {
    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  };

  const allowedLeaveTypes = [
    'Casual Leave',
    'Sick Leave',
    'Earned Leave'
  ];

  const allowedStatuses = [
    'Pending',
    'Approved',
    'Rejected'
  ];

  // ========================================
  // FORMAT PAGINATED PROCEDURE RESPONSE
  // ========================================

  function formatPaginatedResponse(result) {
    const rows = result[0];
    const pagination = result[1][0];
    const summary = result[2][0];

    return {
      data: rows,

      pagination: {
        currentPage: Number(pagination.currentPage),
        pageSize: Number(pagination.pageSize),
        totalRecords: Number(pagination.totalRecords),
        totalPages: Number(pagination.totalPages)
      },

      summary: {
        total: Number(summary.total),
        pending: Number(summary.pending),
        approved: Number(summary.approved),
        rejected: Number(summary.rejected)
      }
    };
  }

  // ========================================
  // PROCEDURE 1: HR LEAVE REQUESTS
  // ========================================

  async function getAllLeaves(
    page,
    limit,
    search,
    status,
    leaveType
  ) {
    const [result] = await db.query(
      'CALL sp_get_all_leaves(?, ?, ?, ?, ?)',
      [page, limit, search, status, leaveType]
    );

    return formatPaginatedResponse(result);
  }

  // ========================================
  // PROCEDURE 2: EMPLOYEE LEAVE HISTORY
  // ========================================

  async function getMyLeaves(
    email,
    page,
    limit,
    paginated
  ) {
    const [result] = await db.query(
      'CALL sp_get_my_leaves(?, ?, ?, ?)',
      [email, page, limit, paginated ? 1 : 0]
    );

    if (!paginated) {
      return result[0];
    }

    return formatPaginatedResponse(result);
  }

  // ========================================
  // PROCEDURE 3: SUBMIT LEAVE
  // ========================================

  async function submitLeave(
    email,
    leaveType,
    startDate,
    endDate,
    reason
  ) {
    const [result] = await db.query(
      'CALL sp_submit_leave(?, ?, ?, ?, ?)',
      [
        email,
        leaveType,
        startDate,
        endDate,
        reason
      ]
    );

    return {
      message: result[0][0].message,
      leaveId: Number(result[0][0].leaveId)
    };
  }

  // ========================================
  // PROCEDURE 4: UPDATE LEAVE STATUS
  // ========================================

  async function updateLeaveStatus(id, status) {
    const [result] = await db.query(
      'CALL sp_update_leave_status(?, ?)',
      [id, status]
    );

    return {
      message: result[0][0].message
    };
  }

  // ========================================
  // PROCEDURE 5: UNPAGINATED HR LEAVES
  // ========================================

  async function getAllLeavesUnpaginated() {
    const [result] = await db.query(
      'CALL sp_get_all_leaves_unpaginated()'
    );

    return result[0];
  }

  // ========================================
  // API: SUBMIT LEAVE REQUEST
  // ========================================

  router.post(
    '/',
    authenticateToken,
    async (req, res) => {

      try {

        const {
          leaveType,
          startDate,
          endDate,
          reason
        } = req.body ?? {};

        // Validate required fields

        if (
          typeof leaveType !== 'string' ||
          !leaveType.trim() ||
          !startDate ||
          !endDate ||
          typeof reason !== 'string' ||
          !reason.trim()
        ) {
          return res.status(400).json({
            message: 'Please fill all required fields.'
          });
        }

        // Validate leave type

        if (!allowedLeaveTypes.includes(leaveType)) {
          return res.status(400).json({
            message: 'Invalid leave type.'
          });
        }

        // Validate dates

        if (
          !validDate(startDate) ||
          !validDate(endDate)
        ) {
          return res.status(400).json({
            message: 'Invalid leave dates.'
          });
        }

        if (startDate > endDate) {
          return res.status(400).json({
            message:
              'End date cannot be before start date.'
          });
        }

        // Call stored procedure

        const result = await submitLeave(
          req.user.email,
          leaveType,
          startDate,
          endDate,
          reason.trim()
        );

        return res.status(201).json(result);

      } catch (error) {

        if (error.sqlState === '45000') {

          if (
            error.sqlMessage === 'Employee not found.'
          ) {
            return res.status(404).json({
              message: 'Employee not found.'
            });
          }

          if (
            error.sqlMessage ===
            'You have already applied for leave on the selected dates. Please select different dates.'
          ) {
            return res.status(409).json({
              message: error.sqlMessage
            });
          }

          if (
            error.sqlMessage ===
              'Please fill all required fields.' ||
            error.sqlMessage ===
              'End date cannot be before start date.'
          ) {
            return res.status(400).json({
              message: error.sqlMessage
            });
          }
        }

        console.error(
          'Submit leave stored procedure error:',
          error
        );

        return res.status(500).json({
          message: 'Unable to submit leave request.'
        });
      }
    }
  );

  // ========================================
  // API: EMPLOYEE LEAVE HISTORY
  // ========================================

  router.get(
    '/my-leaves',
    authenticateToken,
    async (req, res) => {

      try {

        const paginated = wantsPagination(req);
        const pagination = getPagination(req);

        if (!pagination) {
          return res.status(400).json({
            message: 'Invalid pagination parameters.'
          });
        }

        const result = await getMyLeaves(
          req.user.email,
          pagination.page,
          pagination.limit,
          paginated
        );

        return res.json(result);

      } catch (error) {

        if (
          error.sqlState === '45000' &&
          error.sqlMessage === 'Employee not found.'
        ) {
          return res.status(404).json({
            message: 'Employee not found.'
          });
        }

        console.error(
          'Employee leave history error:',
          error
        );

        return res.status(500).json({
          message: 'Unable to load leave history.'
        });
      }
    }
  );

  // ========================================
  // API: HR LEAVE REQUESTS
  // ========================================

  router.get(
    '/',
    authenticateToken,
    authorizeHR,
    async (req, res) => {

      try {

        const search = req.query.search ?? '';
        const status = req.query.status ?? '';
        const leaveType = req.query.leaveType ?? '';

        // Validate filter parameters

        if (
          typeof search !== 'string' ||
          typeof status !== 'string' ||
          typeof leaveType !== 'string'
        ) {
          return res.status(400).json({
            message: 'Invalid filter parameters.'
          });
        }

        const searchText = search.trim();

        if (searchText.length > 100) {
          return res.status(400).json({
            message:
              'Search text cannot exceed 100 characters.'
          });
        }

        if (
          status &&
          !allowedStatuses.includes(status)
        ) {
          return res.status(400).json({
            message: 'Invalid leave status.'
          });
        }

        if (
          leaveType &&
          !allowedLeaveTypes.includes(leaveType)
        ) {
          return res.status(400).json({
            message: 'Invalid leave type.'
          });
        }

        // Backward compatibility using procedure

        if (
          !wantsPagination(req) &&
          !searchText &&
          !status &&
          !leaveType
        ) {
          const result =
            await getAllLeavesUnpaginated();

          return res.json(result);
        }

        // Validate pagination

        const pagination = getPagination(req);

        if (!pagination) {
          return res.status(400).json({
            message: 'Invalid pagination parameters.'
          });
        }

        // Call paginated stored procedure

        const result = await getAllLeaves(
          pagination.page,
          pagination.limit,
          searchText,
          status,
          leaveType
        );

        return res.json(result);

      } catch (error) {

        console.error(
          'HR stored procedure error:',
          error
        );

        return res.status(500).json({
          message: 'Unable to load leave requests.'
        });
      }
    }
  );

  // ========================================
  // API: APPROVE OR REJECT LEAVE
  // ========================================

  router.patch(
    '/:id/status',
    authenticateToken,
    authorizeHR,
    async (req, res) => {

      try {

        const id = Number(req.params.id);
        const { status } = req.body ?? {};

        // Validate leave request ID

        if (
          !Number.isSafeInteger(id) ||
          id < 1
        ) {
          return res.status(400).json({
            message: 'Invalid leave request ID.'
          });
        }

        // Validate status

        if (
          !['Approved', 'Rejected'].includes(status)
        ) {
          return res.status(400).json({
            message: 'Invalid leave status.'
          });
        }

        // Call stored procedure

        const result = await updateLeaveStatus(
          id,
          status
        );

        return res.json(result);

      } catch (error) {

        if (error.sqlState === '45000') {

          if (
            error.sqlMessage ===
            'Leave request not found or already processed.'
          ) {
            return res.status(404).json({
              message: error.sqlMessage
            });
          }

          if (
            error.sqlMessage ===
              'Invalid leave request ID.' ||
            error.sqlMessage ===
              'Invalid leave status.'
          ) {
            return res.status(400).json({
              message: error.sqlMessage
            });
          }
        }

        console.error(
          'Update leave status stored procedure error:',
          error
        );

        return res.status(500).json({
          message: 'Unable to update leave status.'
        });
      }
    }
  );

  return router;
};