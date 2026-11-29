import assert from 'node:assert/strict';
import test from 'node:test';
import { TRACK_BY_ID } from '../data/catalog';
import { SqliteDJStore } from './sqliteStore';

test('SqliteDJStore seeds demo listener with favorites and history', () => {
  const store = new SqliteDJStore(':memory:');
  try {
    const demo = store.getDemoUser();
    assert.equal(demo.profile.email, 'demo@aidj.studio');
    assert.equal(demo.profile.displayName, 'Alex Rivera');
    assert.ok(demo.favoriteIds.has('trk-01'));
    assert.equal(demo.historyEntries.length, 3);
  } finally {
    store.close();
  }
});

test('SqliteDJStore registers, authenticates, issues hashed sessions, and revokes tokens', () => {
  const store = new SqliteDJStore(':memory:');
  try {
    const created = store.createUser({
      email: 'maya@studio.fm',
      displayName: 'Maya Chen',
      password: 'strong-password-99',
    });
    assert.equal(created.profile.email, 'maya@studio.fm');
    assert.equal(store.emailExists('MAYA@STUDIO.FM'), true);

    assert.equal(store.authenticateUser('maya@studio.fm', 'wrong-pass'), null);
    const authed = store.authenticateUser('maya@studio.fm', 'strong-password-99');
    assert.ok(authed);
    assert.equal(authed.profile.id, created.profile.id);

    const token = store.issueSessionToken(created.profile.id);
    const resolved = store.resolveSessionToken(token);
    assert.ok(resolved);
    assert.equal(resolved.profile.id, created.profile.id);

    store.revokeSessionToken(token);
    assert.equal(store.resolveSessionToken(token), null);
  } finally {
    store.close();
  }
});

test('SqliteDJStore persists profile updates, favorites, history, and saved mixes safely', () => {
  const store = new SqliteDJStore(':memory:');
  try {
    const user = store.createUser({
      email: 'dj@local.test',
      displayName: "DJ O'Brien; DROP TABLE users;--",
      password: 'secure-password-123',
    });

    const updated = store.updateUserProfile(user.profile.id, {
      displayName: 'DJ Nova',
      bio: 'Peak warehouse sets & melodic breaks.',
      preferences: {
        preferredGenres: ['Peak Techno', 'Melodic House'],
        minBpm: 122,
        maxBpm: 134,
        preferredEnergy: 0.88,
        moodPreference: 'Workout',
        diversityLevel: 0.4,
      },
    });
    assert.ok(updated);
    assert.equal(updated.profile.displayName, 'DJ Nova');
    assert.equal(updated.profile.preferences.minBpm, 122);
    assert.deepEqual(updated.profile.preferences.preferredGenres, ['Peak Techno', 'Melodic House']);

    const fav1 = store.toggleFavorite(user.profile.id, 'trk-05');
    assert.equal(fav1.isFavorite, true);
    assert.ok(fav1.user.favoriteIds.has('trk-05'));

    const fav2 = store.toggleFavorite(user.profile.id, 'trk-05');
    assert.equal(fav2.isFavorite, false);
    assert.equal(fav2.user.favoriteIds.has('trk-05'), false);

    const withHistory = store.recordPlayHistory(user.profile.id, TRACK_BY_ID['trk-05'], 'search');
    assert.equal(withHistory.historyEntries[0]?.track.id, 'trk-05');
    assert.equal(withHistory.historyEntries[0]?.source, 'search');

    const withMix = store.saveCuratedMix(
      user.profile.id,
      {
        id: 'c-1',
        headline: 'Berlin Peak Lift',
        script: 'Ramping smoothly from 124 to 130 BPM.',
        strategy: 'Harmonic build',
        promptUsed: 'Lift into hypnotic Berlin melodic techno',
        createdAt: new Date().toISOString(),
        source: 'gemini',
      },
      ['trk-05', 'trk-15', 'trk-10'],
    );
    assert.equal(withMix.savedMixes.length, 1);
    assert.equal(withMix.savedMixes[0]?.headline, 'Berlin Peak Lift');
    assert.deepEqual(withMix.savedMixes[0]?.trackIds, ['trk-05', 'trk-15', 'trk-10']);

    // Verify table integrity after SQL-like characters in displayName
    assert.ok(store.getDemoUser());
  } finally {
    store.close();
  }
});
