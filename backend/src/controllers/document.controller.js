const { query } = require('../config/database');
const { successResponse, errorResponse } = require('../utils/helper.util');
const { logger } = require('../utils/logger.util');
const { BUCKET_NAME, FILE_CONFIG } = require('../config/s3');
const { generateUploadUrl, generateDownloadUrl, extractKeyFromUrl } = require('../services/s3.service');

const ALLOWED_TYPES = [...FILE_CONFIG.allowedDocumentTypes, ...FILE_CONFIG.allowedImageTypes];

const storageReady = () =>
  Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && process.env.AWS_REGION && BUCKET_NAME);

const toDocument = (row) => ({
  id: row.id,
  siteId: row.site_id,
  title: row.title,
  description: row.description,
  category: row.category,
  fileType: row.file_type,
  fileSize: row.file_size !== null ? Number(row.file_size) : null,
  version: row.version,
  uploadedBy: row.uploaded_by,
  uploadedByName: row.uploaded_by_name || undefined,
  createdAt: row.created_at
});

/**
 * Documents kept for a site, newest first
 * @route GET /api/documents/site/:siteId
 */
const getSiteDocuments = async (req, res) => {
  try {
    const result = await query(
      `SELECT d.*, u.name AS uploaded_by_name
       FROM documents d LEFT JOIN users u ON u.id = d.uploaded_by
       WHERE d.site_id = $1
       ORDER BY d.created_at DESC`,
      [req.params.siteId]
    );
    res.json(successResponse('Site documents', result.rows.map(toDocument)));
  } catch (error) {
    logger.error('Failed to load documents', { error: error.message });
    res.status(500).json(errorResponse('Failed to load documents'));
  }
};

/**
 * Step 1 of an upload: a short-lived link the app sends the file to
 * @route POST /api/documents/upload-url
 */
const getUploadUrl = async (req, res) => {
  try {
    if (!storageReady()) {
      return res.status(503).json(errorResponse('File storage is not set up on this server yet'));
    }
    const { filename, fileType } = req.body;
    if (!ALLOWED_TYPES.includes(fileType)) {
      return res.status(400).json(errorResponse('Upload a PDF, Word, Excel or image file'));
    }
    const { uploadUrl, key } = await generateUploadUrl('documents', filename, fileType);
    res.json(successResponse('Upload link ready', { uploadUrl, key, expiresIn: 300 }));
  } catch (error) {
    logger.error('Failed to create upload link', { error: error.message });
    res.status(500).json(errorResponse('Failed to create upload link'));
  }
};

/**
 * Step 2 of an upload: record the file once it is stored
 * @route POST /api/documents
 */
const createDocument = async (req, res) => {
  try {
    const { siteId, title, description, category, key, fileType, fileSize } = req.body;
    if (!ALLOWED_TYPES.includes(fileType)) {
      return res.status(400).json(errorResponse('Upload a PDF, Word, Excel or image file'));
    }
    const fileUrl = `https://${BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;

    // A file with the same title on the same site becomes its next version.
    const previous = await query(
      'SELECT COALESCE(MAX(version), 0) AS v FROM documents WHERE site_id = $1 AND title = $2',
      [siteId, title]
    );
    const result = await query(
      `INSERT INTO documents (site_id, uploaded_by, title, description, file_url, file_type, file_size, version, category)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [siteId, req.user.id, title, description || null, fileUrl, fileType, fileSize || null, Number(previous.rows[0].v) + 1, category]
    );
    logger.info('Document recorded', { documentId: result.rows[0].id, siteId });
    res.status(201).json(successResponse('Document saved', toDocument(result.rows[0])));
  } catch (error) {
    logger.error('Failed to save document', { error: error.message });
    res.status(500).json(errorResponse('Failed to save document'));
  }
};

/**
 * A short-lived link to open a document
 * @route GET /api/documents/:documentId/download
 */
const getDownloadUrl = async (req, res) => {
  try {
    if (!storageReady()) {
      return res.status(503).json(errorResponse('File storage is not set up on this server yet'));
    }
    const result = await query('SELECT file_url FROM documents WHERE id = $1', [req.params.documentId]);
    const key = extractKeyFromUrl(result.rows[0].file_url);
    const downloadUrl = await generateDownloadUrl(key);
    res.json(successResponse('Download link ready', { downloadUrl, expiresIn: 3600 }));
  } catch (error) {
    logger.error('Failed to create download link', { error: error.message });
    res.status(500).json(errorResponse('Failed to create download link'));
  }
};

module.exports = { getSiteDocuments, getUploadUrl, createDocument, getDownloadUrl };
