const { query } = require('../config/database');
const { successResponse, errorResponse } = require('../utils/helper.util');
const { logger } = require('../utils/logger.util');
const { canAccessSite } = require('../middleware/rbac.middleware');

const SUPERVISING_ROLES = ['supervisor', 'manager', 'admin'];

// What each person may move a task to. Workers move their own work forward;
// supervisors and above can also reopen or cancel.
const WORKER_MOVES = {
  pending: ['in_progress', 'completed'],
  in_progress: ['completed', 'pending'],
  completed: [],
  cancelled: []
};

const toTask = (row) => ({
  id: row.id,
  siteId: row.site_id,
  siteName: row.site_name || undefined,
  assignedTo: row.assigned_to,
  assignedToName: row.assigned_to_name || undefined,
  createdBy: row.created_by,
  title: row.title,
  description: row.description,
  status: row.status,
  priority: row.priority,
  dueDate: row.due_date,
  completedAt: row.completed_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const SELECT_TASKS = `
  SELECT t.*, s.name AS site_name, u.name AS assigned_to_name
  FROM tasks t
  LEFT JOIN sites s ON s.id = t.site_id
  LEFT JOIN users u ON u.id = t.assigned_to`;

/**
 * Create a task for someone on the site
 * @route POST /api/tasks
 */
const createTask = async (req, res) => {
  try {
    const { siteId, assignedTo, title, description, priority, dueDate } = req.body;

    const assignee = await query(
      `SELECT u.id FROM users u
       JOIN site_users su ON su.user_id = u.id AND su.site_id = $1
       WHERE u.id = $2 AND u.status = 'active'`,
      [siteId, assignedTo]
    );
    if (assignee.rows.length === 0) {
      return res.status(400).json(errorResponse('That person is not an active member of this site'));
    }

    const result = await query(
      `INSERT INTO tasks (site_id, assigned_to, created_by, title, description, priority, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [siteId, assignedTo, req.user.id, title, description || null, priority || 'medium', dueDate || null]
    );
    const created = await query(`${SELECT_TASKS} WHERE t.id = $1`, [result.rows[0].id]);

    logger.info('Task created', { taskId: result.rows[0].id, siteId, assignedTo });
    res.status(201).json(successResponse('Task created', toTask(created.rows[0])));
  } catch (error) {
    logger.error('Failed to create task', { error: error.message });
    res.status(500).json(errorResponse('Failed to create task'));
  }
};

/**
 * Tasks assigned to the signed-in person, open ones first
 * @route GET /api/tasks/my
 */
const getMyTasks = async (req, res) => {
  try {
    const params = [req.user.id];
    let where = 't.assigned_to = $1';
    if (req.query.status) {
      params.push(req.query.status);
      where += ` AND t.status = $${params.length}`;
    }
    const result = await query(
      `${SELECT_TASKS} WHERE ${where}
       ORDER BY (t.status IN ('completed', 'cancelled')), t.due_date NULLS LAST, t.created_at DESC`,
      params
    );
    res.json(successResponse('Your tasks', result.rows.map(toTask)));
  } catch (error) {
    logger.error('Failed to load tasks', { error: error.message });
    res.status(500).json(errorResponse('Failed to load tasks'));
  }
};

/**
 * Every task on a site
 * @route GET /api/tasks/site/:siteId
 */
const getSiteTasks = async (req, res) => {
  try {
    const params = [req.params.siteId];
    let where = 't.site_id = $1';
    if (req.query.status) {
      params.push(req.query.status);
      where += ` AND t.status = $${params.length}`;
    }
    const result = await query(
      `${SELECT_TASKS} WHERE ${where} ORDER BY t.due_date NULLS LAST, t.created_at DESC`,
      params
    );
    res.json(successResponse('Site tasks', result.rows.map(toTask)));
  } catch (error) {
    logger.error('Failed to load site tasks', { error: error.message });
    res.status(500).json(errorResponse('Failed to load site tasks'));
  }
};

/**
 * Move a task to a new status
 * @route PUT /api/tasks/:taskId/status
 */
const updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status } = req.body;

    const found = await query('SELECT * FROM tasks WHERE id = $1', [taskId]);
    if (found.rows.length === 0) {
      return res.status(404).json(errorResponse('Task not found'));
    }
    const task = found.rows[0];

    const isAssignee = task.assigned_to === req.user.id;
    const supervises = SUPERVISING_ROLES.includes(req.user.role) && (await canAccessSite(req.user, task.site_id));

    if (!isAssignee && !supervises) {
      return res.status(403).json(errorResponse('Only the assignee or a supervisor on this site can update this task'));
    }
    if (!supervises && !WORKER_MOVES[task.status].includes(status)) {
      return res.status(400).json(errorResponse(`A ${task.status.replace('_', ' ')} task cannot be moved to ${status.replace('_', ' ')}`));
    }

    await query(
      'UPDATE tasks SET status = $1, completed_at = $2 WHERE id = $3',
      [status, status === 'completed' ? new Date() : null, taskId]
    );
    const updated = await query(`${SELECT_TASKS} WHERE t.id = $1`, [taskId]);
    res.json(successResponse('Task updated', toTask(updated.rows[0])));
  } catch (error) {
    logger.error('Failed to update task', { error: error.message });
    res.status(500).json(errorResponse('Failed to update task'));
  }
};

module.exports = { createTask, getMyTasks, getSiteTasks, updateTaskStatus };
