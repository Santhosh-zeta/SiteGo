/**
 * Role-Based Access Control Middleware
 * Checks if authenticated user has required role
 */

/**
 * Check if user has one of the allowed roles
 * @param {Array} allowedRoles - Array of allowed roles
 * @returns {Function} Express middleware
 */
const checkRole = (allowedRoles) => {
  return (req, res, next) => {
    // Check if user is authenticated
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Check if user has required role
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions.',
        required: allowedRoles,
        current: req.user.role
      });
    }

    // User has required role, continue
    next();
  };
};

/**
 * Check if user is Admin
 */
const isAdmin = checkRole(['admin']);

/**
 * Check if user is Manager or Admin
 */
const isManagerOrAdmin = checkRole(['manager', 'admin']);

/**
 * Check if user is Supervisor, Manager or Admin
 */
const isSupervisorOrAbove = checkRole(['supervisor', 'manager', 'admin']);

/**
 * Check if user can access worker features
 */
const isWorkerOrAbove = checkRole(['worker', 'supervisor', 'manager', 'admin']);

/**
 * Check if user owns the resource or is admin
 * @param {String} resourceUserIdField - Field name in req.params or req.body containing user id
 */
const isOwnerOrAdmin = (resourceUserIdField = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Admin can access everything
    if (req.user.role === 'admin') {
      return next();
    }

    // Get resource user id from params or body
    const resourceUserId = req.params[resourceUserIdField] || req.body[resourceUserIdField];

    // Check if current user owns the resource
    if (parseInt(resourceUserId) === req.user.id) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Access denied. You can only access your own resources.'
    });
  };
};

/**
 * Role hierarchy check
 * @param {String} targetRole - Target role to check against
 * @returns {Boolean}
 */
const hasHigherRole = (userRole, targetRole) => {
  const hierarchy = {
    'worker': 1,
    'supervisor': 2,
    'manager': 3,
    'admin': 4
  };

  return hierarchy[userRole] >= hierarchy[targetRole];
};

/**
 * Check if user can manage another user
 * Users can only manage users with lower role
 */
const canManageUser = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  // Admin can manage everyone
  if (req.user.role === 'admin') {
    return next();
  }

  // Get target user role from request
  const targetRole = req.body.role || req.params.role;

  if (!targetRole) {
    return next(); // Let the controller handle validation
  }

  // Check hierarchy
  if (!hasHigherRole(req.user.role, targetRole)) {
    return res.status(403).json({
      success: false,
      message: 'You cannot manage users with equal or higher roles'
    });
  }

  next();
};

/**
 * Site access.
 * Admins and managers work across every site. Supervisors and workers only
 * reach the sites they are assigned to in site_users.
 */
const SITE_WIDE_ROLES = ['admin', 'manager'];

const canAccessSite = async (user, siteId) => {
  if (!user) return false;
  if (SITE_WIDE_ROLES.includes(user.role)) return true;
  const id = Number(siteId);
  if (!Number.isInteger(id) || id <= 0) return false;
  const { query } = require('../config/database');
  const result = await query('SELECT 1 FROM site_users WHERE site_id = $1 AND user_id = $2', [id, user.id]);
  return result.rows.length > 0;
};

const denySite = (res) =>
  res.status(403).json({ success: false, message: 'You are not assigned to this site' });

/**
 * Only lets the request through when the user may work on the site named in
 * req.params.siteId (from = 'params') or req.body.siteId (from = 'body').
 * When the body has no siteId the request goes on, so the controller can use
 * the site it already knows (for example a report being updated).
 */
const requireSiteAccess = (from = 'params') => async (req, res, next) => {
  try {
    const siteId = from === 'body' ? req.body && req.body.siteId : req.params.siteId;
    if (from === 'body' && (siteId === undefined || siteId === null)) return next();
    if (await canAccessSite(req.user, siteId)) return next();
    return denySite(res);
  } catch (error) {
    return next(error);
  }
};

/**
 * Builds a check for a record that belongs to a site, such as an issue or a
 * report: looks up its site, then applies the site rule. People named on the
 * record (for example who reported an issue) keep access to it.
 */
const requireRecordSiteAccess = ({ table, param, people = [] }) => async (req, res, next) => {
  try {
    const { query } = require('../config/database');
    const cols = ['site_id', ...people].join(', ');
    const result = await query(`SELECT ${cols} FROM ${table} WHERE id = $1`, [req.params[param]]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Not found' });
    }
    const row = result.rows[0];
    if (people.some((col) => row[col] === req.user.id)) return next();
    if (await canAccessSite(req.user, row.site_id)) return next();
    return denySite(res);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  canAccessSite,
  requireSiteAccess,
  requireRecordSiteAccess,
  checkRole,
  isAdmin,
  isManagerOrAdmin,
  isSupervisorOrAbove,
  isWorkerOrAbove,
  isOwnerOrAdmin,
  canManageUser,
  hasHigherRole
};
