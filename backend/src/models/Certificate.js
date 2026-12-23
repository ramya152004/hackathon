const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  certificateNumber: { type: String, required: true, unique: true },
  candidateId: { type: String, required: true, unique: true },
  batchId: { type: String, required: true, index: true },
  verificationCode: { type: String, required: true, unique: true },
  verificationUrl: String,
  candidateName: String,
  courseName: String,
  centreName: String,
  districtName: String,
  grade: String,
  status: { type: String, default: 'ACTIVE' },
  issuedAt: String,
  revokedAt: String,
  revokedBy: String,
  revokedById: String,
  revocationReason: String,
  pdfFilename: String,
  pdfStoragePath: String,
  downloadToken: String,
  phone: String,
  nationalId: String
});

certificateSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.models.Certificate || mongoose.model('Certificate', certificateSchema);
