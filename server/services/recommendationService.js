const User = require('../models/User');
const Incident = require('../models/Incident');
const { ROLES, ACTIVE_INCIDENT_STATUSES } = require('../utils/constants');

const extractServiceKeywords = (service) => {
  const raw = [
    service.category || '',
    ...(Array.isArray(service.tags) ? service.tags : []),
    ...(service.name ? service.name.split(/[\s\-_/]+/) : []),
  ];
  return Array.from(
    new Set(
      raw
        .map((item) => item.trim().toLowerCase())
        .filter((item) => item.length >= 2)
    )
  );
};

/**
 * Rule-based engineer recommendation engine.
 * Scoring:
 *   - Service ownership: +50
 *   - Matching skills: +30
 *   - Availability ('available'): +20
 *   - Each active assigned incident: -10
 */
const rankEngineersForService = async (service) => {
  let candidates = await User.find({ role: ROLES.ENGINEER, active: true }).select('-password');
  if (!candidates.length) {
    candidates = await User.find({ role: ROLES.ADMIN, active: true }).select('-password');
  }
  if (!candidates.length) {
    return [];
  }

  const candidateIds = candidates.map((c) => c._id);
  const workloadAgg = await Incident.aggregate([
    {
      $match: {
        assignedTo: { $in: candidateIds },
        status: { $in: ACTIVE_INCIDENT_STATUSES },
      },
    },
    {
      $group: {
        _id: '$assignedTo',
        count: { $sum: 1 },
      },
    },
  ]);

  const workloadMap = new Map(workloadAgg.map((item) => [String(item._id), item.count]));
  const serviceKeywords = extractServiceKeywords(service);
  const ownerId = service.owner ? String(service.owner._id || service.owner) : null;

  const ranked = candidates.map((engineer) => {
    let score = 0;
    const reasons = [];

    if (ownerId && String(engineer._id) === ownerId) {
      score += 50;
      reasons.push('Service owner (+50)');
    }

    const engineerSkills = (engineer.skills || []).map((s) => s.trim().toLowerCase());
    const matchedSkills = engineerSkills.filter((skill) =>
      serviceKeywords.some((kw) => kw === skill || kw.includes(skill) || skill.includes(kw))
    );
    if (matchedSkills.length > 0) {
      score += 30;
      reasons.push(`Matching skills: ${matchedSkills.join(', ')} (+30)`);
    }

    if (engineer.availability === 'available') {
      score += 20;
      reasons.push('Currently available (+20)');
    } else {
      reasons.push(`Availability: ${engineer.availability} (+0)`);
    }

    const activeCount = workloadMap.get(String(engineer._id)) || 0;
    if (activeCount > 0) {
      const penalty = activeCount * 10;
      score -= penalty;
      reasons.push(`${activeCount} active assigned incident${activeCount > 1 ? 's' : ''} (-${penalty})`);
    } else {
      reasons.push('No active assigned incidents (0 penalty)');
    }

    return {
      engineer: engineer.toJSON(),
      score,
      reasons,
      activeIncidentCount: activeCount,
      matchedSkills,
      isOwner: Boolean(ownerId && String(engineer._id) === ownerId),
    };
  });

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.activeIncidentCount - b.activeIncidentCount;
  });

  return ranked;
};

module.exports = { rankEngineersForService };
