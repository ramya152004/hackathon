const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  batchNumber: { type: String, required: true },
  courseName: String,
  centreId: String,
  centreName: String,
  districtId: String,
  districtName: String,
  candidateCount: { type: Number, default: 0 },
  status: { type: String, default: 'DRAFT' },
  districtApprovals: { type: [mongoose.Schema.Types.Mixed], default: [] },
  cycleCount: { type: Number, default: 1 },
  validationErrors: { type: [mongoose.Schema.Types.Mixed], default: [] },
  auditHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  rejectionReason: String,
  returnReason: String,
  submittedAt: String,
  isStuck: { type: Boolean, default: false },
  stuckHours: Number,
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { minimize: false });

batchSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.models.Batch || mongoose.model('Batch', batchSchema);
