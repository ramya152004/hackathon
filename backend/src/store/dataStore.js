const mongoose = require('mongoose');
const Batch = require('../models/Batch');
const Candidate = require('../models/Candidate');
const Certificate = require('../models/Certificate');
const AuditLog = require('../models/AuditLog');

const toPlain = (doc) => doc ? doc.toJSON ? doc.toJSON() : doc : doc;

class DataStore {
  constructor() {
    this.locks = new Map();
  }

  async initDatabase() {
    if (mongoose.connection.readyState !== 1) {
      const uri = process.env.MONGODB_URI;
      if (!uri) throw new Error('MONGODB_URI is required');
      await mongoose.connect(uri);
    }
    await Promise.all([
      Batch.createIndexes(),
      Candidate.createIndexes(),
      Certificate.createIndexes(),
      AuditLog.createIndexes()
    ]);
    if (await Batch.countDocuments() === 0) {
      await this.reset();
    }
    return true;
  }

  getDatabaseStatus() {
    return {
      mode: mongoose.connection.readyState === 1 ? 'mongodb' : 'disconnected',
      connected: mongoose.connection.readyState === 1,
      detail: mongoose.connection.readyState === 1 ? 'Connected to MongoDB' : 'MongoDB not connected'
    };
  }

  async reset() {
    await Promise.all([
      Batch.deleteMany({}),
      Candidate.deleteMany({}),
      Certificate.deleteMany({}),
      AuditLog.deleteMany({})
    ]);

    const batches = [
      { id: 'batch-north-large-01', batchNumber: 'BATCH-2026-N01', courseName: 'Solar PV Installer', centreId: 'centre-apex-01', centreName: 'Apex Skills Academy', districtId: 'district-north', districtName: 'North District', candidateCount: 60, status: 'PENDING_DISTRICT', districtApprovals: [], cycleCount: 1, validationErrors: [], auditHistory: [] },
      { id: 'batch-north-small-02', batchNumber: 'BATCH-2026-N02', courseName: 'CNC Machine Operator', centreId: 'centre-apex-01', centreName: 'Apex Skills Academy', districtId: 'district-north', districtName: 'North District', candidateCount: 25, status: 'PENDING_DISTRICT', districtApprovals: [], cycleCount: 1, validationErrors: [], auditHistory: [] },
      { id: 'batch-south-03', batchNumber: 'BATCH-2026-S01', courseName: 'Retail Associate', centreId: 'centre-horizon-02', centreName: 'Horizon Skills Institute', districtId: 'district-south', districtName: 'South District', candidateCount: 40, status: 'PENDING_DISTRICT', districtApprovals: [], cycleCount: 1, validationErrors: [], auditHistory: [] }
    ].map((batch) => ({ ...batch, createdAt: new Date().toISOString() }));

    await Batch.insertMany(batches);
    const candidates = [];
    for (const batch of batches) {
      for (let i = 1; i <= batch.candidateCount; i++) {
        candidates.push({
          id: `cand-${batch.id}-${i}`,
          batchId: batch.id,
          fullName: `Fake Candidate ${i}`,
          phone: `9${String(i).padStart(9, '0')}`,
          email: `candidate${i}@${batch.id}.example`,
          nationalId: `FAKE-${batch.id}-${i}`,
          dob: '2000-01-01',
          marksPercentage: 70 + (i % 30),
          grade: i % 2 ? 'A' : 'A+',
          createdAt: new Date().toISOString()
        });
      }
    }
    await Candidate.insertMany(candidates);

    await Certificate.insertMany([
      { id: 'cert-uuid-001', certificateNumber: 'PRAGATI-2026-N01-0001', candidateId: 'cand-seed-001', batchId: 'batch-north-large-01', verificationCode: 'VERIF-7721-ABCD', verificationUrl: 'http://localhost:3000/api/public/verify/VERIF-7721-ABCD', candidateName: 'Rahul S. Verma', courseName: 'Solar PV Installer', centreName: 'Apex Skills Academy', districtName: 'North District', grade: 'A', status: 'ACTIVE', issuedAt: '2026-11-20T12:00:00Z', phone: '+91 98765 43210', nationalId: 'XXXX-XXXX-9912' },
      { id: 'cert-uuid-002', certificateNumber: 'PRAGATI-2026-N01-0002', candidateId: 'cand-seed-002', batchId: 'batch-north-large-01', verificationCode: 'VERIF-8832-EFGH', verificationUrl: 'http://localhost:3000/api/public/verify/VERIF-8832-EFGH', candidateName: 'Pooja K. Sharma', courseName: 'Solar PV Installer', centreName: 'Apex Skills Academy', districtName: 'North District', grade: 'A+', status: 'REVOKED', issuedAt: '2026-11-19T10:00:00Z', revokedAt: '2026-11-20T14:30:00Z', revocationReason: 'Training centre audit revealed irregular attendance records', phone: '+91 98123 45678', nationalId: 'XXXX-XXXX-4421' }
    ]);
  }

  async withBatchLock(batchId, callback) {
    const previous = this.locks.get(batchId) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    this.locks.set(batchId, previous.then(() => current));
    await previous;
    try {
      return await callback();
    } finally {
      release();
      if (this.locks.get(batchId) === previous.then(() => current)) this.locks.delete(batchId);
    }
  }

  async saveBatch(batch) {
    await Batch.updateOne({ id: batch.id }, { $set: batch }, { upsert: true });
  }

  async createBatch(batch) {
    await Batch.create(batch);
    return batch;
  }

  async logAudit(actor, action, entityType, entityId, metadata = {}) {
    const entry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      actorId: actor.id || actor.sub || 'anonymous',
      actorUsername: actor.username || 'anonymous',
      actorRole: actor.role || 'PUBLIC',
      action,
      entityType,
      entityId,
      metadata
    };
    await AuditLog.create(entry);
    return entry;
  }

  async recordBatchAudit(batch, actor, decision, reason = null) {
    const historyEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      actorId: actor.sub || actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      decision,
      reason: reason || null,
      batchRevision: batch.cycleCount,
      status: batch.status
    };
    batch.auditHistory = batch.auditHistory || [];
    batch.auditHistory.push(historyEntry);
    await this.saveBatch(batch);
    await this.logAudit(actor, decision, 'BATCH', batch.id, { decision, reason, revision: batch.cycleCount, newStatus: batch.status });
    return historyEntry;
  }

  async findBatchById(id) {
    return toPlain(await Batch.findOne({ id }).lean());
  }

  async getAllBatches() {
    return (await Batch.find({}).lean()).map(toPlain);
  }

  async getCandidatesForBatch(batchId) {
    return (await Candidate.find({ batchId }).lean()).map(toPlain);
  }

  async setCandidatesForBatch(batchId, newCandidates) {
    await Candidate.deleteMany({ batchId });
    const created = newCandidates.map((candidate, index) => ({
      id: `cand-${batchId}-${index + 1}`,
      batchId,
      ...candidate,
      createdAt: new Date().toISOString()
    }));
    if (created.length) await Candidate.insertMany(created);
    return created;
  }

  async findCertificateByCandidateId(candidateId) {
    return toPlain(await Certificate.findOne({ candidateId }).lean());
  }

  async findCertificatesByBatchId(batchId) {
    return (await Certificate.find({ batchId }).lean()).map(toPlain);
  }

  async findCertificateByCode(code) {
    return toPlain(await Certificate.findOne({ $or: [{ certificateNumber: code }, { verificationCode: code }, { id: code }] }).lean());
  }

  async insertCertificate(cert) {
    try {
      await Certificate.create(cert);
      return cert;
    } catch (error) {
      if (error && error.code === 11000) throw new Error('UNIQUE_CONSTRAINT_VIOLATION');
      throw error;
    }
  }

  async saveCertificateRevocation(cert) {
    await Certificate.updateOne({ id: cert.id }, { $set: cert });
  }

  async atomicApprove(batchId, expectedStatus, update) {
    const query = { id: batchId, status: expectedStatus };
    if (Array.isArray(expectedStatus)) query.status = { $in: expectedStatus };
    return toPlain(await Batch.findOneAndUpdate(query, { $set: update }, { new: true }).lean());
  }

  async atomicDistrictApprove(batchId, officerId, officerName, cycleCount) {
    const vote = { officerId, officerName, timestamp: new Date().toISOString(), cycleCount };
    return toPlain(await Batch.findOneAndUpdate(
      { id: batchId, status: { $in: ['PENDING_DISTRICT', 'DISTRICT_PARTIAL_APPROVED'] }, 'districtApprovals': { $not: { $elemMatch: { officerId, cycleCount } } } },
      [
        { $set: { districtApprovals: { $concatArrays: [{ $ifNull: ['$districtApprovals', []] }, [vote]] } } },
        {
          $set: {
            status: {
              $cond: [
                { $eq: [{ $size: '$districtApprovals' }, 2] },
                { $cond: [{ $gt: ['$candidateCount', 50] }, 'PENDING_QUALITY', 'PENDING_STATE'] },
                'DISTRICT_PARTIAL_APPROVED'
              ]
            }
          }
        }
      ],
      { new: true, updatePipeline: true }
    ).lean());
  }
}

const dataStore = new DataStore();

module.exports = { dataStore };
