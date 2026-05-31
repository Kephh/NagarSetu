import Incident from '../models/Incident.js';

// Run daily — archives resolved/closed incidents older than 90 days
export async function runArchiveIncidents() {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  const result = await Incident.updateMany(
    {
      status: { $in: ['resolved', 'verified', 'closed'] },
      updatedAt: { $lt: ninetyDaysAgo },
      isArchived: { $ne: true },
    },
    {
      $set: { isArchived: true, archivedAt: new Date() },
    }
  );

  if (result.modifiedCount > 0) {
    console.log(`[Archive] Archived ${result.modifiedCount} old incidents`);
  }

  return { archived: result.modifiedCount };
}
