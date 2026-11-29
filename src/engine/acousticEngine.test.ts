import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acousticMatchScore,
  bpmCompatibility,
  buildTransitionChain,
  camelotCompatibility,
  camelotWheelDistance,
  computeTransitionAnalysis,
  formatDuration,
  generateSmartQueue,
  optimizeQueueOrder,
  rankRecommendations,
  scoreQueueCandidate,
} from './acousticEngine';
import { TRACK_CATALOG } from '../data/catalog';
import type { AcousticProfile, UserPreferences } from '../types/dj';

test('camelotWheelDistance wraps cleanly across 12 and 1', () => {
  assert.equal(camelotWheelDistance(12, 1), 1);
  assert.equal(camelotWheelDistance(1, 12), 1);
  assert.equal(camelotWheelDistance(8, 9), 1);
  assert.equal(camelotWheelDistance(1, 7), 6);
});

test('camelotCompatibility scores exact, adjacent, relative, and clashing keys accurately', () => {
  assert.equal(camelotCompatibility('8A', '8A').score, 100);
  assert.equal(camelotCompatibility('8A', '9A').score, 95);
  assert.equal(camelotCompatibility('12A', '1A').score, 95);
  assert.equal(camelotCompatibility('8A', '8B').score, 92);
  const clash = camelotCompatibility('1A', '7B');
  assert.ok(clash.score < 50, `Expected clash score < 50, got ${clash.score}`);
});

test('bpmCompatibility recognizes locked tempos and half/double time relationships', () => {
  assert.equal(bpmCompatibility(122, 123).score, 100);
  assert.equal(bpmCompatibility(120, 124).score, 94);
  assert.equal(bpmCompatibility(130, 65).score, 100);
  assert.ok(bpmCompatibility(92, 132).score < 60);
});

test('acousticMatchScore rewards closer feature vectors and genre filter match', () => {
  const houseTrack = TRACK_CATALOG.find((t) => t.id === 'trk-01')!;
  const technoTrack = TRACK_CATALOG.find((t) => t.id === 'trk-10')!;
  const profile: AcousticProfile = {
    targetBpm: 122,
    energy: 0.72,
    danceability: 0.81,
    valence: 0.45,
    acousticness: 0.18,
    genreFilter: 'Melodic House',
  };
  const houseScore = acousticMatchScore(houseTrack, profile);
  const technoScore = acousticMatchScore(technoTrack, profile);
  assert.ok(houseScore >= 94, `Expected house score >= 94, got ${houseScore}`);
  assert.ok(houseScore > technoScore + 20);
});

test('scoreQueueCandidate applies repetition penalty and rewards preferred genres', () => {
  const anchor = TRACK_CATALOG.find((t) => t.id === 'trk-01')!;
  const candidate = TRACK_CATALOG.find((t) => t.id === 'trk-07')!;
  const prefs: UserPreferences = {
    preferredGenres: ['Melodic House', 'Afro Organic'],
    minBpm: 118,
    maxBpm: 128,
    preferredEnergy: 0.75,
    moodPreference: 'Late Night',
    diversityLevel: 0.6,
  };

  const fresh = scoreQueueCandidate(candidate, anchor, prefs, new Set(), new Set(['trk-07']), []);
  const repeated = scoreQueueCandidate(
    candidate,
    anchor,
    prefs,
    new Set(['trk-07']),
    new Set(['trk-07']),
    [],
  );

  assert.equal(fresh.repetitionPenalty, 0);
  assert.equal(repeated.repetitionPenalty, 18);
  assert.ok(fresh.totalScore > repeated.totalScore + 10);
});

test('generateSmartQueue builds a duplicate-free personalized queue excluding active track', () => {
  const anchor = TRACK_CATALOG[0];
  const prefs: UserPreferences = {
    preferredGenres: ['Melodic House', 'Peak Techno'],
    minBpm: 120,
    maxBpm: 130,
    preferredEnergy: 0.8,
    moodPreference: 'Focus',
    diversityLevel: 0.5,
  };

  const generated = generateSmartQueue(
    TRACK_CATALOG,
    anchor,
    prefs,
    new Set(),
    new Set(['trk-02']),
    'build',
    5,
  );

  assert.equal(generated.length, 5);
  const ids = new Set(generated.map((t) => t.id));
  assert.equal(ids.size, 5);
  assert.equal(ids.has(anchor.id), false);
});

test('computeTransitionAnalysis selects Harmonic Blend for compatible tracks and Echo Out for large BPM jumps', () => {
  const t1 = TRACK_CATALOG.find((t) => t.id === 'trk-01')!;
  const t2 = TRACK_CATALOG.find((t) => t.id === 'trk-02')!;
  const slow = TRACK_CATALOG.find((t) => t.id === 'trk-11')!;

  const smooth = computeTransitionAnalysis(t1, t2);
  assert.equal(smooth.technique, 'Harmonic Blend');
  assert.ok(smooth.overallScore >= 90);

  const jump = computeTransitionAnalysis(t1, slow);
  assert.equal(jump.technique, 'Echo Out');
  assert.ok(jump.overallScore < smooth.overallScore);
});

test('optimizeQueueOrder improves or maintains harmonic continuity and follows build arc', () => {
  const deck = TRACK_CATALOG.find((t) => t.id === 'trk-01')!;
  const messyQueue = [
    TRACK_CATALOG.find((t) => t.id === 'trk-10')!,
    TRACK_CATALOG.find((t) => t.id === 'trk-11')!,
    TRACK_CATALOG.find((t) => t.id === 'trk-07')!,
    TRACK_CATALOG.find((t) => t.id === 'trk-02')!,
  ];

  const { ordered, avgBefore, avgAfter } = optimizeQueueOrder(deck, messyQueue, 'build');
  assert.equal(ordered.length, messyQueue.length);
  assert.ok(avgAfter >= avgBefore, `Expected optimized avg (${avgAfter}) >= before (${avgBefore})`);
  assert.equal(ordered[0].id, 'trk-07');
});

test('rankRecommendations excludes active and queued tracks and respects limit', () => {
  const deck = TRACK_CATALOG[0];
  const exclude = new Set([TRACK_CATALOG[0].id, TRACK_CATALOG[1].id, TRACK_CATALOG[2].id]);
  const profile: AcousticProfile = {
    targetBpm: 122,
    energy: 0.74,
    danceability: 0.82,
    valence: 0.5,
    acousticness: 0.2,
    genreFilter: 'All',
  };
  const recs = rankRecommendations(TRACK_CATALOG, deck, exclude, profile, 5);
  assert.equal(recs.length, 5);
  for (const r of recs) {
    assert.equal(exclude.has(r.track.id), false);
  }
  assert.ok(recs[0].matchScore >= recs[4].matchScore);
});

test('buildTransitionChain and formatDuration handle boundaries cleanly', () => {
  const chain = buildTransitionChain(TRACK_CATALOG[0], [TRACK_CATALOG[1], TRACK_CATALOG[2]]);
  assert.equal(chain.length, 2);
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(248), '4:08');
  assert.equal(formatDuration(-5), '0:00');
});
