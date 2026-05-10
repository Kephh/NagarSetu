import User from '../models/User.js';
import Vote from '../models/Vote.js';
import Incident from '../models/Incident.js';

/**
 * Settles karma for all voters and the poster when an incident is resolved.
 * Handles contradictions if present.
 */
export async function settleKarma(incident) {
  if (incident.karmaSettled) return;

  const votes = await Vote.find({ incident: incident._id });
  const posterUser = await User.findById(incident.poster);

  // Settle voter karma
  for (const vote of votes) {
    const voter = await User.findById(vote.user);
    if (!voter) continue;

    if (incident.resolutionSide === 'confirmed') {
      // Confirmed side wins → confirmers get +10, disputers get -5
      if (vote.type === 'confirm') {
        voter.addKarma(10, 'voted_correct_side', incident._id);
      } else {
        voter.addKarma(-5, 'voted_wrong_side', incident._id);
      }
    } else if (incident.resolutionSide === 'disputed') {
      // Disputed side wins → disputers get +10, confirmers get -5
      if (vote.type === 'dispute') {
        voter.addKarma(10, 'voted_correct_side', incident._id);
      } else {
        voter.addKarma(-5, 'voted_wrong_side', incident._id);
      }
    }
    await voter.save({ validateBeforeSave: false });
  }

  // Poster of resolved incident gets +25
  if (posterUser) {
    posterUser.addKarma(25, 'incident_resolved', incident._id);
    await posterUser.save({ validateBeforeSave: false });
  }

  // Handle contradiction: losing poster gets -15
  if (incident.hasContradiction && incident.contradictingIncident) {
    const other = await Incident.findById(incident.contradictingIncident);
    if (other && !other.karmaSettled) {
      const otherPoster = await User.findById(other.poster);
      if (otherPoster) {
        otherPoster.addKarma(-15, 'contradiction_lost', other._id);
        await otherPoster.save({ validateBeforeSave: false });
      }
      other.resolutionSide = 'disputed';
      other.karmaSettled = true;
      other.status = 'closed';
      await other.save();

      // Settle karma for votes on the other incident too
      const otherVotes = await Vote.find({ incident: other._id });
      for (const ov of otherVotes) {
        const ovoter = await User.findById(ov.user);
        if (!ovoter) continue;
        if (ov.type === 'confirm') {
          ovoter.addKarma(-5, 'voted_wrong_side', other._id);
        } else {
          ovoter.addKarma(10, 'voted_correct_side', other._id);
        }
        await ovoter.save({ validateBeforeSave: false });
      }
    }
  }

  incident.karmaSettled = true;
  await incident.save();
}
