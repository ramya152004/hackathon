const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

class PostgresAdapter {
  constructor() {
    this.pool = null;
    this.connected = false;
    this.lastError = null;
    this._writeQueue = Promise.resolve();
  }

  enqueueWrite(fn, label) {
    if (!this.connected || !this.pool) return Promise.resolve();
    this._writeQueue = this._writeQueue
      .then(() => fn())
      .catch((err) => {
        console.error(`[CertiFlow DB] Persistence failed (${label}):`, err.message);
      });
    return this._writeQueue;
  }

  isEnabled() {
    if (process.env.NODE_ENV === 'test' && process.env.USE_PG_IN_TESTS !== 'true') {
      return false;
    }
    return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
  }

  getStatus() {
    if (!this.isEnabled()) {
      return { mode: 'memory', connected: false, detail: 'DATABASE_URL not configured (in-memory mode)' };
    }
    if (this.connected) {
      return { mode: 'postgresql', connected: true, detail: 'Connected to PostgreSQL' };
    }
    return {
      mode: 'memory-fallback',
      connected: false,
      detail: this.lastError || 'PostgreSQL connection failed; running in-memory fallback'
    };
  }

  async init(dataStore) {
    if (!this.isEnabled()) {
      return false;
    }

    try {
      const url = process.env.DATABASE_URL.trim();
      const useSsl =
        process.env.PGSSL === 'true' ||
        url.includes('sslmode=require') ||
        url.includes('render.com');

      this.pool = new Pool({
        connectionString: url,
        ssl: useSsl ? { rejectUnauthorized: false } : false
      });

      await this.pool.query('SELECT 1');

      const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
      await this.pool.query(schemaSql);

      await this._seedIfEmpty(dataStore);
      await this._hydrateStore(dataStore);

      this.connected = true;
      this.lastError = null;
      console.log('[CertiFlow DB] Connected to PostgreSQL and synced schema.');
      return true;
    } catch (err) {
      this.connected = false;
      this.lastError = err.message;
      console.error('[CertiFlow DB] PostgreSQL connection failed, falling back to in-memory store:', err.message);
      if (this.pool) {
        await this.pool.end().catch(() => {});
        this.pool = null;
      }
      return false;
    }
  }

  async _seedIfEmpty(dataStore) {
    // Seed districts & training centres referenced by default demo users and batches
    const districts = [
      { id: 'district-north', code: 'NORTH', name: 'North District' },
      { id: 'district-south', code: 'SOUTH', name: 'South District' }
    ];
    for (const d of districts) {
      await this.pool.query(
        `INSERT INTO districts (id, code, name) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [d.id, d.code, d.name]
      );
    }

    const centres = [
      { id: 'centre-apex-01', code: 'APEX-01', name: 'Apex Skills Academy', districtId: 'district-north' },
      { id: 'centre-horizon-02', code: 'HORIZON-02', name: 'Horizon Skills Institute', districtId: 'district-south' }
    ];
    for (const c of centres) {
      await this.pool.query(
        `INSERT INTO training_centres (id, code, name, district_id) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.code, c.name, c.districtId]
      );
    }

    const { rows: batchCountRows } = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM batches');
    if (batchCountRows[0].cnt === 0) {
      for (const batch of dataStore.batches) {
        await this.upsertBatch(batch);
      }
    }

    const { rows: certCountRows } = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM certificates');
    if (certCountRows[0].cnt === 0) {
      for (const cert of dataStore.certificates) {
        await this.insertCertificate(cert);
      }
    }
  }

  async _hydrateStore(dataStore) {
    const [batchRes, candRes, certRes, auditRes] = await Promise.all([
      this.pool.query('SELECT * FROM batches ORDER BY created_at ASC'),
      this.pool.query('SELECT * FROM candidates ORDER BY created_at ASC'),
      this.pool.query('SELECT * FROM certificates ORDER BY issued_at ASC'),
      this.pool.query('SELECT * FROM audit_logs ORDER BY timestamp ASC')
    ]);

    dataStore.batches = batchRes.rows.map((r) => ({
      id: r.id,
      batchNumber: r.batch_number,
      courseName: r.course_name,
      centreId: r.centre_id,
      centreName: r.centre_name,
      districtId: r.district_id,
      districtName: r.district_name,
      candidateCount: r.candidate_count,
      status: r.status,
      districtApprovals: Array.isArray(r.district_approvals) ? r.district_approvals : [],
      cycleCount: r.cycle_count,
      validationErrors: Array.isArray(r.validation_errors) ? r.validation_errors : [],
      auditHistory: Array.isArray(r.audit_history) ? r.audit_history : [],
      rejectionReason: r.rejection_reason || undefined,
      returnReason: r.return_reason || undefined,
      submittedAt: r.submitted_at ? new Date(r.submitted_at).toISOString() : undefined,
      isStuck: Boolean(r.is_stuck),
      stuckHours: r.stuck_hours || undefined,
      createdAt: new Date(r.created_at).toISOString()
    }));

    dataStore.candidates = candRes.rows.map((r) => ({
      id: r.id,
      batchId: r.batch_id,
      fullName: r.full_name,
      phone: r.phone,
      email: r.email,
      nationalId: r.national_id,
      dob: r.dob instanceof Date ? r.dob.toISOString().slice(0, 10) : String(r.dob).slice(0, 10),
      marksPercentage: Number(r.marks_percentage),
      grade: r.grade,
      createdAt: new Date(r.created_at).toISOString()
    }));

    dataStore.certificates = certRes.rows.map((r) => ({
      id: r.id,
      certificateNumber: r.certificate_number,
      candidateId: r.candidate_id,
      batchId: r.batch_id,
      verificationCode: r.verification_code,
      verificationUrl: r.verification_url,
      candidateName: r.candidate_name,
      courseName: r.course_name,
      centreName: r.centre_name,
      districtName: r.district_name,
      grade: r.grade,
      status: r.status,
      issuedAt: new Date(r.issued_at).toISOString(),
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
      revokedBy: r.revoked_by || null,
      revokedById: r.revoked_by_id || null,
      revocationReason: r.revocation_reason || null,
      pdfFilename: r.pdf_filename || null,
      pdfStoragePath: r.pdf_storage_path || null,
      downloadToken: r.download_token || null,
      phone: r.phone || null,
      nationalId: r.national_id || null
    }));

    dataStore.auditLogs = auditRes.rows.map((r) => ({
      id: r.id,
      timestamp: new Date(r.timestamp).toISOString(),
      actorId: r.actor_id,
      actorUsername: r.actor_username,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      metadata: r.metadata || {}
    }));
  }

  async _ensureDistrictAndCentre(batch) {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO districts (id, code, name) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
      [batch.districtId, batch.districtId.toUpperCase().slice(0, 32), batch.districtName || batch.districtId]
    );
    await this.pool.query(
      `INSERT INTO training_centres (id, code, name, district_id) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
      [batch.centreId, batch.centreId.toUpperCase().slice(0, 64), batch.centreName || batch.centreId, batch.districtId]
    );
  }

  async upsertBatch(batch) {
    if (!this.pool) return;
    await this._ensureDistrictAndCentre(batch);
    await this.pool.query(
      `INSERT INTO batches (
        id, batch_number, course_name, centre_id, centre_name, district_id, district_name,
        candidate_count, cycle_count, status, district_approvals, validation_errors, audit_history,
        rejection_reason, return_reason, submitted_at, is_stuck, stuck_hours, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb,
        $14, $15, $16, $17, $18, $19, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        course_name = EXCLUDED.course_name,
        candidate_count = EXCLUDED.candidate_count,
        cycle_count = EXCLUDED.cycle_count,
        status = EXCLUDED.status,
        district_approvals = EXCLUDED.district_approvals,
        validation_errors = EXCLUDED.validation_errors,
        audit_history = EXCLUDED.audit_history,
        rejection_reason = EXCLUDED.rejection_reason,
        return_reason = EXCLUDED.return_reason,
        submitted_at = EXCLUDED.submitted_at,
        is_stuck = EXCLUDED.is_stuck,
        stuck_hours = EXCLUDED.stuck_hours,
        updated_at = NOW()`,
      [
        batch.id,
        batch.batchNumber,
        batch.courseName,
        batch.centreId,
        batch.centreName,
        batch.districtId,
        batch.districtName,
        batch.candidateCount || 0,
        batch.cycleCount || 1,
        batch.status || 'DRAFT',
        JSON.stringify(batch.districtApprovals || []),
        JSON.stringify(batch.validationErrors || []),
        JSON.stringify(batch.auditHistory || []),
        batch.rejectionReason || null,
        batch.returnReason || null,
        batch.submittedAt || null,
        Boolean(batch.isStuck),
        batch.stuckHours || null,
        batch.createdAt || new Date().toISOString()
      ]
    );
  }

  async replaceCandidates(batchId, candidates) {
    if (!this.pool) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM candidates WHERE batch_id = $1', [batchId]);
      for (const c of candidates) {
        await client.query(
          `INSERT INTO candidates (
            id, batch_id, full_name, phone, email, national_id, dob, marks_percentage, grade, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            c.id,
            batchId,
            c.fullName,
            c.phone,
            c.email,
            c.nationalId,
            c.dob,
            c.marksPercentage,
            c.grade,
            c.createdAt || new Date().toISOString()
          ]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async insertCertificate(cert) {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO certificates (
        id, certificate_number, candidate_id, batch_id, verification_code, verification_url,
        candidate_name, course_name, centre_name, district_name, grade,
        pdf_filename, pdf_storage_path, download_token, phone, national_id,
        status, revocation_reason, revoked_at, revoked_by, revoked_by_id, issued_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21, $22
      ) ON CONFLICT (id) DO NOTHING`,
      [
        cert.id,
        cert.certificateNumber,
        cert.candidateId,
        cert.batchId,
        cert.verificationCode,
        cert.verificationUrl,
        cert.candidateName,
        cert.courseName,
        cert.centreName,
        cert.districtName,
        cert.grade || 'PASS',
        cert.pdfFilename || null,
        cert.pdfStoragePath || null,
        cert.downloadToken || null,
        cert.phone || null,
        cert.nationalId || null,
        cert.status || 'ACTIVE',
        cert.revocationReason || null,
        cert.revokedAt || null,
        cert.revokedBy || null,
        cert.revokedById || null,
        cert.issuedAt || new Date().toISOString()
      ]
    );
  }

  async updateCertificateRevocation(cert) {
    if (!this.pool) return;
    await this.pool.query(
      `UPDATE certificates
       SET status = $2, revoked_at = $3, revoked_by = $4, revoked_by_id = $5, revocation_reason = $6
       WHERE id = $1`,
      [
        cert.id,
        cert.status,
        cert.revokedAt,
        cert.revokedBy || null,
        cert.revokedById || null,
        cert.revocationReason || null
      ]
    );
  }

  async insertAuditLog(entry) {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO audit_logs (
        id, timestamp, actor_id, actor_username, actor_role, action, entity_type, entity_id, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.timestamp,
        entry.actorId,
        entry.actorUsername,
        entry.actorRole,
        entry.action,
        entry.entityType,
        entry.entityId,
        JSON.stringify(entry.metadata || {})
      ]
    );
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.connected = false;
    }
  }
}

const postgresAdapter = new PostgresAdapter();

module.exports = {
  postgresAdapter
};
