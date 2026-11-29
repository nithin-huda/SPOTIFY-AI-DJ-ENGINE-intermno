import type {
  AcousticProfile,
  CamelotKey,
  CamelotLetter,
  CandidateScoreBreakdown,
  EnergyArc,
  MixTechnique,
  RecommendationItem,
  Track,
  TransitionAnalysis,
  UserPreferences,
} from '../types/dj';

export interface ParsedCamelot {
  number: number;
  letter: CamelotLetter;
}

export function parseCamelotKey(key: CamelotKey): ParsedCamelot {
  const match = /^(1[0-2]|[1-9])([AB])$/.exec(key);
  if (!match) {
    return { number: 8, letter: 'A' };
  }
  return {
    number: Number(match[1]),
    letter: match[2] as CamelotLetter,
  };
}

export function camelotWheelDistance(a: number, b: number): number {
  const raw = Math.abs(a - b) % 12;
  return Math.min(raw, 12 - raw);
}

export function camelotCompatibility(
  fromKey: CamelotKey,
  toKey: CamelotKey,
): { score: number; relation: string } {
  const a = parseCamelotKey(fromKey);
  const b = parseCamelotKey(toKey);
  const dist = camelotWheelDistance(a.number, b.number);
  const sameLetter = a.letter === b.letter;

  if (dist === 0 && sameLetter) {
    return { score: 100, relation: 'Exact Key Match' };
  }
  if (dist === 0 && !sameLetter) {
    return {
      score: 92,
      relation: b.letter === 'B' ? 'Relative Major Shift' : 'Relative Minor Shift',
    };
  }
  if (dist === 1 && sameLetter) {
    const isUp = (a.number % 12) + 1 === b.number;
    return {
      score: 95,
      relation: isUp ? 'Adjacent Fifth (+1)' : 'Adjacent Fourth (-1)',
    };
  }
  if (dist === 2 && sameLetter) {
    const isUp = ((a.number + 1) % 12) + 1 === b.number;
    return {
      score: 82,
      relation: isUp ? 'Energy Boost (+2)' : 'Harmonic Step (-2)',
    };
  }
  if (dist === 1 && !sameLetter) {
    return { score: 79, relation: 'Diagonal Modal Blend' };
  }
  if (dist === 5 && sameLetter) {
    return { score: 66, relation: 'Semitone Lift' };
  }
  const score = Math.max(28, 70 - dist * 8 - (sameLetter ? 0 : 8));
  return { score, relation: 'Key Contrast' };
}

export function bpmCompatibility(
  fromBpm: number,
  toBpm: number,
): { score: number; effectiveDelta: number } {
  if (fromBpm <= 0 || toBpm <= 0) {
    return { score: 50, effectiveDelta: 0 };
  }

  const directDelta = Math.abs(toBpm - fromBpm);
  const doubleDelta = Math.abs(toBpm * 2 - fromBpm);
  const halfDelta = Math.abs(toBpm / 2 - fromBpm);

  const effectiveDelta = Math.min(directDelta, doubleDelta, halfDelta);
  const pctDiff = effectiveDelta / fromBpm;

  if (pctDiff <= 0.015) {
    return { score: 100, effectiveDelta: Math.round(toBpm - fromBpm) };
  }
  if (pctDiff <= 0.035) {
    return { score: 94, effectiveDelta: Math.round(toBpm - fromBpm) };
  }
  if (pctDiff <= 0.065) {
    return { score: 82, effectiveDelta: Math.round(toBpm - fromBpm) };
  }
  if (pctDiff <= 0.12) {
    return { score: 64, effectiveDelta: Math.round(toBpm - fromBpm) };
  }
  const score = Math.max(25, Math.round(64 - (pctDiff - 0.12) * 180));
  return { score, effectiveDelta: Math.round(toBpm - fromBpm) };
}

export function acousticMatchScore(track: Track, profile: AcousticProfile): number {
  const bpmNormDiff = Math.min(1, Math.abs(track.bpm - profile.targetBpm) / 36);
  const energyDiff = Math.abs(track.energy - profile.energy);
  const danceDiff = Math.abs(track.danceability - profile.danceability);
  const valenceDiff = Math.abs(track.valence - profile.valence);
  const acousticDiff = Math.abs(track.acousticness - profile.acousticness);

  const weightedError =
    bpmNormDiff * 0.28 +
    energyDiff * 0.26 +
    danceDiff * 0.18 +
    valenceDiff * 0.16 +
    acousticDiff * 0.12;

  let score = Math.round((1 - weightedError) * 100);
  if (profile.genreFilter !== 'All' && track.genre !== profile.genreFilter) {
    score -= 14;
  }
  return Math.max(12, Math.min(99, score));
}

/**
 * Multi-factor Smart Queue candidate scoring combining BPM, Camelot Harmony,
 * Energy continuity, User Preferences, Favourite boost, Artist Diversity bonus,
 * and Recently Played repetition penalty.
 */
export function scoreQueueCandidate(
  candidate: Track,
  anchorTrack: Track,
  preferences: UserPreferences,
  recentTrackIds: ReadonlySet<string>,
  favoriteTrackIds: ReadonlySet<string>,
  existingQueue: Track[] = [],
): CandidateScoreBreakdown {
  const bpm = bpmCompatibility(anchorTrack.bpm, candidate.bpm);
  const harmonic = camelotCompatibility(anchorTrack.camelotKey, candidate.camelotKey);
  const energyScore = Math.max(
    25,
    Math.round(100 - Math.abs(candidate.energy - preferences.preferredEnergy) * 105),
  );

  let preferenceScore = 60;
  if (preferences.preferredGenres.length === 0 || preferences.preferredGenres.includes(candidate.genre)) {
    preferenceScore += 24;
  }
  if (candidate.bpm >= preferences.minBpm && candidate.bpm <= preferences.maxBpm) {
    preferenceScore += 10;
  }
  if (favoriteTrackIds.has(candidate.id)) {
    preferenceScore += 6;
  }
  preferenceScore = Math.min(100, preferenceScore);

  const sameArtistInQueue =
    existingQueue.some((t) => t.artist === candidate.artist) || anchorTrack.artist === candidate.artist;
  const sameGenreCount = existingQueue.filter((t) => t.genre === candidate.genre).length;
  const diversityBonus = sameArtistInQueue
    ? -8
    : sameGenreCount === 0
      ? Math.round(6 * preferences.diversityLevel)
      : 2;

  const repetitionPenalty = recentTrackIds.has(candidate.id) ? 18 : 0;

  const rawTotal =
    bpm.score * 0.26 +
    harmonic.score * 0.28 +
    energyScore * 0.22 +
    preferenceScore * 0.24 +
    diversityBonus -
    repetitionPenalty;

  return {
    trackId: candidate.id,
    totalScore: Math.max(10, Math.min(99, Math.round(rawTotal))),
    bpmScore: bpm.score,
    harmonicScore: harmonic.score,
    energyScore,
    preferenceScore,
    diversityBonus,
    repetitionPenalty,
  };
}

/**
 * Generates an intelligent, duplicate-free Smart Queue tailored to the active song,
 * user listening preferences, favourites, and listening history.
 */
export function generateSmartQueue(
  catalog: Track[],
  currentTrack: Track,
  preferences: UserPreferences,
  recentTrackIds: ReadonlySet<string>,
  favoriteTrackIds: ReadonlySet<string>,
  energyArc: EnergyArc,
  count = 5,
): Track[] {
  const pool = catalog.filter((t) => t.id !== currentTrack.id);
  const selected: Track[] = [];
  let cursor = currentTrack;

  while (selected.length < count && pool.length > 0) {
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < pool.length; i += 1) {
      const candidate = pool[i];
      const breakdown = scoreQueueCandidate(
        candidate,
        cursor,
        preferences,
        recentTrackIds,
        favoriteTrackIds,
        selected,
      );
      if (breakdown.totalScore > bestScore) {
        bestScore = breakdown.totalScore;
        bestIdx = i;
      }
    }

    const [picked] = pool.splice(bestIdx, 1);
    selected.push(picked);
    cursor = picked;
  }

  return optimizeQueueOrder(currentTrack, selected, energyArc).ordered;
}

export function computeTransitionAnalysis(fromTrack: Track, toTrack: Track): TransitionAnalysis {
  const harmonic = camelotCompatibility(fromTrack.camelotKey, toTrack.camelotKey);
  const bpm = bpmCompatibility(fromTrack.bpm, toTrack.bpm);
  const energyDelta = Number((toTrack.energy - fromTrack.energy).toFixed(2));
  const energyContinuity = Math.max(40, Math.round(100 - Math.abs(energyDelta) * 95));

  const overallScore = Math.round(
    harmonic.score * 0.48 + bpm.score * 0.34 + energyContinuity * 0.18,
  );

  let technique: MixTechnique = 'Harmonic Blend';
  let recommendedCrossfadeSec = 8;
  let cueNote = 'Long 16-bar phrase overlap; bring in melodic highs smoothly.';

  if (harmonic.score >= 90 && bpm.score >= 90) {
    technique = 'Harmonic Blend';
    recommendedCrossfadeSec = 10;
    cueNote = `Seamless ${harmonic.relation.toLowerCase()} lock; blend phrases over 16 bars.`;
  } else if (energyDelta >= 0.12 && bpm.score >= 80) {
    technique = 'Energy Lift';
    recommendedCrossfadeSec = 6;
    cueNote = 'Swap low-end on downbeat drop to accentuate upward energy momentum.';
  } else if (Math.abs(toTrack.bpm - fromTrack.bpm) <= 4 && harmonic.score >= 75) {
    technique = 'EQ Bass Swap';
    recommendedCrossfadeSec = 8;
    cueNote = 'Cut incoming bass to -12 dB, match kick transients, swap lows at bar 8.';
  } else if (Math.abs(toTrack.bpm - fromTrack.bpm) > 10) {
    technique = 'Echo Out';
    recommendedCrossfadeSec = 4;
    cueNote = 'Engage 3/4 beat delay tail on outgoing breakdown before dropping next intro.';
  } else {
    technique = 'Filter Sweep';
    recommendedCrossfadeSec = 6;
    cueNote = 'High-pass outgoing groove at 450 Hz while opening incoming low-pass filter.';
  }

  return {
    fromTrackId: fromTrack.id,
    toTrackId: toTrack.id,
    overallScore: Math.max(10, Math.min(99, overallScore)),
    harmonicScore: harmonic.score,
    bpmScore: bpm.score,
    bpmDelta: toTrack.bpm - fromTrack.bpm,
    harmonicRelation: harmonic.relation,
    energyDelta,
    recommendedCrossfadeSec,
    technique,
    cueNote,
  };
}

export function buildTransitionChain(currentTrack: Track, queue: Track[]): TransitionAnalysis[] {
  const chain = [currentTrack, ...queue];
  const results: TransitionAnalysis[] = [];
  for (let i = 0; i < chain.length - 1; i += 1) {
    results.push(computeTransitionAnalysis(chain[i], chain[i + 1]));
  }
  return results;
}

export function rankRecommendations(
  catalog: Track[],
  currentTrack: Track,
  excludeIds: Set<string>,
  profile: AcousticProfile,
  limit = 6,
  preferences?: UserPreferences,
  favoriteIds?: ReadonlySet<string>,
): RecommendationItem[] {
  const nowIso = new Date().toISOString();
  const candidates = catalog.filter((t) => !excludeIds.has(t.id));

  const scored = candidates.map((track) => {
    const profileScore = acousticMatchScore(track, profile);
    const harmonic = camelotCompatibility(currentTrack.camelotKey, track.camelotKey);
    const bpm = bpmCompatibility(currentTrack.bpm, track.bpm);

    let prefBonus = 0;
    if (preferences && preferences.preferredGenres.includes(track.genre)) {
      prefBonus += 4;
    }
    if (favoriteIds?.has(track.id)) {
      prefBonus += 3;
    }

    const combined = Math.round(
      profileScore * 0.56 + harmonic.score * 0.28 + bpm.score * 0.16 + prefBonus,
    );

    const bpmDelta = track.bpm - currentTrack.bpm;
    const reasonParts: string[] = [];
    if (harmonic.score >= 90) {
      reasonParts.push(`${harmonic.relation} (${track.camelotKey})`);
    } else {
      reasonParts.push(`Key ${track.camelotKey}`);
    }
    if (Math.abs(bpmDelta) <= 3) {
      reasonParts.push('Locked tempo');
    } else {
      reasonParts.push(`${bpmDelta > 0 ? '+' : ''}${bpmDelta} BPM`);
    }
    if (Math.abs(track.energy - profile.energy) <= 0.12) {
      reasonParts.push('Matches target energy');
    }

    return {
      track,
      matchScore: Math.max(15, Math.min(99, combined)),
      harmonicCompatibility: harmonic.score,
      bpmDelta,
      reason: reasonParts.join(' · '),
      streamedAt: nowIso,
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore || b.harmonicCompatibility - a.harmonicCompatibility);
  return scored.slice(0, limit);
}

export function optimizeQueueOrder(
  currentTrack: Track,
  queue: Track[],
  energyArc: EnergyArc,
): { ordered: Track[]; avgBefore: number; avgAfter: number } {
  if (queue.length <= 1) {
    const singleChain = buildTransitionChain(currentTrack, queue);
    const avg = singleChain.length > 0 ? singleChain[0].overallScore : 100;
    return { ordered: [...queue], avgBefore: avg, avgAfter: avg };
  }

  const beforeChain = buildTransitionChain(currentTrack, queue);
  const avgBefore = Math.round(
    beforeChain.reduce((acc, item) => acc + item.overallScore, 0) / beforeChain.length,
  );

  const remaining = [...queue];
  const ordered: Track[] = [];
  let cursor = currentTrack;
  const totalSteps = queue.length;

  while (remaining.length > 0) {
    const stepIndex = ordered.length;
    const progress = totalSteps > 1 ? stepIndex / (totalSteps - 1) : 1;

    let bestIdx = 0;
    let bestObjective = -Infinity;

    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      const transition = computeTransitionAnalysis(cursor, candidate);

      let arcBonus = 0;
      if (energyArc === 'build') {
        const desiredEnergy = Math.min(0.95, currentTrack.energy + 0.25 * progress);
        arcBonus = (1 - Math.abs(candidate.energy - desiredEnergy)) * 22;
        if (candidate.energy >= cursor.energy - 0.04) arcBonus += 8;
      } else if (energyArc === 'cooldown') {
        const desiredEnergy = Math.max(0.32, currentTrack.energy - 0.35 * progress);
        arcBonus = (1 - Math.abs(candidate.energy - desiredEnergy)) * 24;
        if (candidate.energy <= cursor.energy + 0.04) arcBonus += 8;
      } else if (energyArc === 'peak') {
        arcBonus = candidate.energy * 26;
      } else {
        arcBonus = (1 - Math.abs(candidate.energy - currentTrack.energy)) * 18;
      }

      const objective = transition.overallScore + arcBonus;
      if (objective > bestObjective) {
        bestObjective = objective;
        bestIdx = i;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    ordered.push(picked);
    cursor = picked;
  }

  const afterChain = buildTransitionChain(currentTrack, ordered);
  const avgAfter = Math.round(
    afterChain.reduce((acc, item) => acc + item.overallScore, 0) / afterChain.length,
  );

  return { ordered, avgBefore, avgAfter };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
