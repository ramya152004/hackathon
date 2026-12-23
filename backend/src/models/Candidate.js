const mongoose = require('mongoose');

const candidateSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  batchId: { type: String, required: true, index: true },
  fullName: String,
  phone: String,
  email: String,
  nationalId: String,
  dob: String,
  marksPercentage: Number,
  grade: String,
  createdAt: { type: String, default: () => new Date().toISOString() }
});

candidateSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.models.Candidate || mongoose.model('Candidate', candidateSchema);
