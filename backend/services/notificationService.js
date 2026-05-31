import Notification from '../models/Notification.js';

/**
 * Send notifications to a list of target users.
 * Also emits via Socket.IO if io is available.
 *
 * @param {Object} io - Socket.IO server instance (or null)
 * @param {Array} targets - [{ userId, type? }]
 * @param {string} notificationType - One of the Notification type enum values
 * @param {Object} payload - { title, body, data: { incidentId, incidentTitle, ... } }
 * @param {string} tenantId - Tenant ID
 */
export async function notifyUsers(io, targets, notificationType, payload, tenantId) {
  if (!targets || !targets.length) return;

  const notifications = [];

  for (const target of targets) {
    const userId = target.userId || target.user_id || target;
    if (!userId) continue;

    try {
      const notification = await Notification.create({
        tenantId,
        userId,
        type: notificationType,
        title: payload.title || 'Notification',
        body: payload.body || '',
        data: payload.data || {},
      });
      notifications.push(notification);

      // Real-time push via Socket.IO
      if (io) {
        io.to(`user:${userId}`).emit('notification', {
          id: notification._id,
          type: notificationType,
          title: notification.title,
          body: notification.body,
          data: notification.data,
          createdAt: notification.createdAt,
        });
      }
    } catch (err) {
      console.warn(`[Notify] Failed for user ${userId}:`, err.message);
    }
  }

  return notifications;
}

/**
 * Notify all followers of an incident about a status change or update.
 */
export async function notifyIncidentFollowers(io, incident, notificationType, payload, tenantId) {
  const followers = incident.followers || [];
  if (!followers.length) return;

  const targets = followers.map(userId => ({ userId }));
  return notifyUsers(io, targets, notificationType, {
    title: payload.title || `Update: ${incident.title}`,
    body: payload.body || '',
    data: {
      incidentId: incident._id,
      incidentTitle: incident.title,
      category: incident.category,
      severity: incident.effectiveSeverity || incident.severity,
      ...payload.data,
    },
  }, tenantId);
}

/**
 * Notify the poster of an incident.
 */
export async function notifyPoster(io, incident, notificationType, payload, tenantId) {
  if (!incident.poster || incident.isAnonymous) return;
  return notifyUsers(io, [{ userId: incident.poster }], notificationType, {
    title: payload.title,
    body: payload.body,
    data: {
      incidentId: incident._id,
      incidentTitle: incident.title,
      ...payload.data,
    },
  }, tenantId);
}
