const express = require('express');
const { queueManager } = require('../queues/queueManager');
const { mockWhatsApp } = require('../services/whatsappMock');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { ROLES } = require('../auth/identities');

const router = express.Router();

router.use(authenticateToken, requireRole(ROLES.STATE_OFFICE));

function sanitizeJobResponse(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeJobResponse);
  }

  if (value && typeof value === 'object') {
    const sanitized = {};
    for (const [key, child] of Object.entries(value)) {
      const normalizedKey = key.toLowerCase().replace(/[_-]/g, '');
      if (
        normalizedKey.includes('phone') ||
        normalizedKey === 'verificationcode' ||
        normalizedKey === 'verificationurl'
      ) {
        continue;
      }
      sanitized[key] = sanitizeJobResponse(child);
    }
    return sanitized;
  }

  if (typeof value === 'string') {
    let sanitized = value;
    try {
      const url = new URL(value);
      for (const parameter of ['code', 'verificationCode', 'verification_code']) {
        url.searchParams.delete(parameter);
      }
      if (/\/verify(?:\/|$)/i.test(url.pathname)) {
        url.pathname = url.pathname.replace(/\/verify\/[^/?#]+/i, '/verify/[REDACTED]');
      }
      sanitized = url.toString();
    } catch {
      // Non-URL strings are handled below.
    }

    const protectedDateTokens = [];
    sanitized = sanitized.replace(
      /\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?/g,
      (token) => {
        const placeholder = `__CERTIFLOW_DATE_${protectedDateTokens.length}__`;
        protectedDateTokens.push({ placeholder, token });
        return placeholder;
      }
    );
    sanitized = sanitized.replace(/(?:\+?\d[\d\s-]{8}\d)/g, '[REDACTED]');
    for (const { placeholder, token } of protectedDateTokens) {
      sanitized = sanitized.replace(placeholder, token);
    }
    sanitized = sanitized.replace(/\bcf_vtok_[a-z0-9]+\b/gi, '[REDACTED]');
    sanitized = sanitized.replace(/\bVERIF-[A-Z0-9-]+\b/g, '[REDACTED]');
    return sanitized;
  }

  return value;
}

/**
 * GET /api/jobs/stats
 * Real-time queue health & metrics (active, waiting, completed, failed)
 */
router.get('/stats', (req, res) => {
  return res.status(200).json(sanitizeJobResponse(queueManager.getAllStats()));
});

/**
 * GET /api/jobs/deliveries
 * WhatsApp delivery attempt logs and audit trail
 */
router.get('/deliveries', (req, res) => {
  const logs = mockWhatsApp.getDeliveryLogs();
  return res.status(200).json({
    totalAttempts: logs.length,
    deliveries: sanitizeJobResponse(logs)
  });
});

/**
 * GET /api/jobs/:queueName/:jobId
 * Inspect specific background job status and retry history
 */
router.get('/:queueName/:jobId', (req, res) => {
  const { queueName, jobId } = req.params;
  const queue = queueManager.getQueue(queueName);

  if (!queue) {
    return res.status(404).json({
      error: 'QUEUE_NOT_FOUND',
      message: `Queue '${queueName}' not found. Available: [issuance, whatsapp, sla]`
    });
  }

  const job = queue.getJob(jobId);
  if (!job) {
    return res.status(404).json({
      error: 'JOB_NOT_FOUND',
      message: `Job '${jobId}' not found in queue '${queueName}'.`
    });
  }

  return res.status(200).json(sanitizeJobResponse({ job }));
});

/**
 * POST /api/jobs/trigger-sla-check
 * Trigger delayed-batch SLA escalation check
 */
router.post('/trigger-sla-check', async (req, res) => {
  const thresholdHours = req.body.thresholdHours || 48;
  const job = await queueManager.getQueue('sla').add('check-stuck-batches', { thresholdHours });

  return res.status(202).json({
    message: 'Delayed-batch SLA alert check queued.',
    jobId: job.id,
    status: job.status
  });
});

module.exports = router;
