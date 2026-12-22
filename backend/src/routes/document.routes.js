const express = require('express');
const router = express.Router();

const { getSiteDocuments, getUploadUrl, createDocument, getDownloadUrl } = require('../controllers/document.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const { isSupervisorOrAbove, requireSiteAccess, requireRecordSiteAccess } = require('../middleware/rbac.middleware');
const { validateBody, validateParams, schemas } = require('../utils/validation.util');

/**
 * @route   GET /api/documents/site/:siteId
 * @desc    Drawings, agreements, permits and other files kept for a site
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.get('/site/:siteId', authMiddleware, isSupervisorOrAbove, validateParams(schemas.id), requireSiteAccess(), getSiteDocuments);

/**
 * @route   POST /api/documents/upload-url
 * @desc    Get a short-lived link to upload a file to storage
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.post('/upload-url', authMiddleware, isSupervisorOrAbove, validateBody(schemas.documentUpload), requireSiteAccess('body'), getUploadUrl);

/**
 * @route   POST /api/documents
 * @desc    Record an uploaded file against a site
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.post('/', authMiddleware, isSupervisorOrAbove, validateBody(schemas.createDocument), requireSiteAccess('body'), createDocument);

/**
 * @route   GET /api/documents/:documentId/download
 * @desc    Get a short-lived link to open a document
 * @access  Supervisor, Manager, Admin (on that site)
 */
router.get(
  '/:documentId/download',
  authMiddleware,
  isSupervisorOrAbove,
  validateParams(schemas.id),
  requireRecordSiteAccess({ table: 'documents', param: 'documentId' }),
  getDownloadUrl
);

module.exports = router;
