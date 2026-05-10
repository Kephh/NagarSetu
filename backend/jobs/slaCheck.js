import Incident from '../models/Incident.js';
import User from '../models/User.js';

// Run every 15 minutes — check for SLA breaches
export async function runSlaCheck() {
  const now = new Date();

  // Find incidents past acknowledgment SLA that haven't been acknowledged
  const unacknowledged = await Incident.find({
    status: 'reported',
    'sla.acknowledgeDue': { $lt: now },
    'sla.breached': { $ne: true },
    isHidden: false,
    isArchived: false,
  });

  for (const inc of unacknowledged) {
    inc.sla.breached = true;
    inc.sla.breachCount = (inc.sla.breachCount || 0) + 1;
    await inc.save();
  }

  // Find incidents past resolution SLA
  const unresolved = await Incident.find({
    status: { $in: ['under_review', 'dispatched', 'escalated', 'in_progress'] },
    'sla.resolveDue': { $lt: now },
    isHidden: false,
    isArchived: false,
  });

  for (const inc of unresolved) {
    if (!inc.sla.breached) {
      inc.sla.breached = true;
    }
    inc.sla.breachCount = (inc.sla.breachCount || 0) + 1;

    // Penalize assigned authority after breach (-10 karma per check cycle = per 15min check)
    // But only once per day, so check breachCount
    if (inc.sla.breachCount % 96 === 0) { // ~once per day at 15min intervals
      const assignee = inc.assignedTo?.authority || inc.assignedTo?.ngo;
      if (assignee) {
        const user = await User.findById(assignee);
        if (user) {
          user.addKarma(-10, 'sla_breach_penalty', inc._id);
          await user.save();
        }
      }
    }

    await inc.save();
  }

  const total = unacknowledged.length + unresolved.length;
  if (total > 0) {
    console.log(`[SLA] Found ${unacknowledged.length} unacknowledged, ${unresolved.length} unresolved breaches`);
  }
  return { unacknowledged: unacknowledged.length, unresolved: unresolved.length };
}
