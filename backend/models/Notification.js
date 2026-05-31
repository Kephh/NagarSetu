import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  tenantId: { type: String, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: {
    type: String,
    required: true,
    enum: [
      'new_incident',        // New incident in your area/department
      'status_update',       // Incident you follow changed status
      'escalation',          // Incident escalated to you
      'resolution',          // Incident you posted was resolved
      'field_report',        // New field report on incident you follow
      'comment',             // New comment on incident you follow
      'karma_award',         // You earned karma
      'access_approved',     // Your access request was approved
      'sla_breach',          // SLA breached on your assigned incident
      'system',              // System announcement
    ],
  },
  title: { type: String, required: true, maxlength: 200 },
  body: { type: String, maxlength: 500 },
  data: {
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident' },
    incidentTitle: String,
    category: String,
    severity: String,
    action: String,
    karmaAmount: Number,
  },
  isRead: { type: Boolean, default: false },
  readAt: Date,
}, {
  timestamps: true,
});

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // Auto-delete after 90 days

export default mongoose.model('Notification', notificationSchema);
