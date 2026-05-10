import User from '../models/User.js';

// Run weekly — decays karma for inactive users
export async function runKarmaDecay() {
  const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

  const inactiveUsers = await User.find({
    'karma.lastActivity': { $lt: sixtyDaysAgo },
    'karma.points': { $gt: 100 }, // floor at 100
    isBanned: false,
  });

  let decayed = 0;
  for (const user of inactiveUsers) {
    const decay = Math.ceil(user.karma.points * 0.02); // 2% per week
    const newPoints = Math.max(100, user.karma.points - decay);
    if (newPoints < user.karma.points) {
      user.karma.points = newPoints;
      user.updateKarmaTier();
      user.karmaHistory.push({
        amount: -decay,
        reason: 'inactivity_decay',
        createdAt: new Date(),
      });
      if (user.karmaHistory.length > 50) {
        user.karmaHistory = user.karmaHistory.slice(-50);
      }
      await user.save();
      decayed++;
    }
  }

  // Activate return bonus for users who were decayed
  // When they come back, first 3 posts get 1.5× karma
  for (const user of inactiveUsers) {
    if (!user.returnBonus?.active) {
      user.returnBonus = { active: true, postsRemaining: 3 };
      await user.save();
    }
  }

  console.log(`[KarmaDecay] Decayed ${decayed} users, ${inactiveUsers.length} eligible for return bonus`);
  return { decayed, total: inactiveUsers.length };
}
