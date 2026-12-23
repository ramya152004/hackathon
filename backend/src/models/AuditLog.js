const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  timestamp: { type: String, default: () => new Date().toISOString() },
  actorId: String,
  actorUsername: String,
  actorRole: String,
  action: String,
  entityType: String,
  entityId: String,
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
});

auditLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
