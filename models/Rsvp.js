const mongoose = require('mongoose');

const rsvpSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    phone: { type: String, required: true, trim: true, maxlength: 80 },
    organization: { type: String, required: true, trim: true, maxlength: 300 },
    guests: { type: Number, required: true, min: 1, max: 99 },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Rsvp || mongoose.model('Rsvp', rsvpSchema);
