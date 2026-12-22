const express = require('express');
const router = express.Router();

const { createTask, getMyTasks, getSiteTasks, updateTaskStatus } = require('../controllers/task.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const { isSupervisorOrAbove, requireSiteAccess } = require('../middleware/rbac.middleware');
const { validateBody, validateParams, validateQuery, schemas } = require('../utils/validation.util');

/**
 * @route   POST /api/tasks
 * @desc    Give a task to someone on the site
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.post('/', authMiddleware, isSupervisorOrAbove, validateBody(schemas.createTask), requireSiteAccess('body'), createTask);

/**
 * @route   GET /api/tasks/my
 * @desc    Tasks assigned to me
 * @access  Signed in
 */
router.get('/my', authMiddleware, validateQuery(schemas.taskFilter), getMyTasks);

/**
 * @route   GET /api/tasks/site/:siteId
 * @desc    Every task on a site
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.get('/site/:siteId', authMiddleware, isSupervisorOrAbove, validateParams(schemas.id), validateQuery(schemas.taskFilter), requireSiteAccess(), getSiteTasks);

/**
 * @route   PUT /api/tasks/:taskId/status
 * @desc    Move a task along: the assignee moves it forward, supervisors can also reopen or cancel
 * @access  Assignee, or a supervisor and above on that site
 */
router.put('/:taskId/status', authMiddleware, validateParams(schemas.id), validateBody(schemas.updateTaskStatus), updateTaskStatus);

module.exports = router;
