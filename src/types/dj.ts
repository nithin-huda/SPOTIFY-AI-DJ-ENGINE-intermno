export type CamelotLetter = 'A' | 'B';

export type CamelotKey =
  | '1A' | '2A' | '3A' | '4A' | '5A' | '6A' | '7A' | '8A' | '9A' | '10A' | '11A' | '12A'
  | '1B' | '2B' | '3B' | '4B' | '5B' | '6B' | '7B' | '8B' | '9B' | '10B' | '11B' | '12B';

export type SonicGenre =
  | 'Melodic House'
  | 'Midnight Synth'
  | 'Afro Organic'
  | 'Velvet Downtempo'
  | 'Peak Techno';

export type EnergyArc = 'steady' | 'build' | 'peak' | 'cooldown';

export type MoodTag = 'Focus' | 'Late Night' | 'Sunset' | 'Workout' | 'Chill';

export interface SynthSpec {
  rootHz: number;
  scaleIntervals: number[];
  waveform: 'sine' | 'triangle' | 'sawtooth';
  bassPattern: number[];
  hatDensity: number;
  padWarmth: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: SonicGenre;
  year: number;
  durationSec: number;
  bpm: number;
  camelotKey: CamelotKey;
  musicalKey: string;
  energy: number;
  danceability: number;
  valence: number;
  acousticness: number;
  instrumentalness: number;
  loudnessDb: number;
  coverUrl: string;
  artZoom?: boolean;
  accentHex: string;
  synth: SynthSpec;
}

export interface AcousticProfile {
  targetBpm: number;
  energy: number;
  danceability: number;
  valence: number;
  acousticness: number;
  genreFilter: SonicGenre | 'All';
}

export interface UserPreferences {
  preferredGenres: SonicGenre[];
  minBpm: number;
  maxBpm: number;
  preferredEnergy: number;
  moodPreference: MoodTag;
  diversityLevel: number; // 0.0 (tight genre lock) to 1.0 (high exploration)
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  bio: string;
  planLabel: string;
  createdAt: string;
  preferences: UserPreferences;
}

export interface AuthSessionResponse {
  token: string;
  user: UserProfile;
}

export interface HistoryEntry {
  id: string;
  track: Track;
  playedAt: string;
  source: 'deck' | 'queue' | 'search' | 'mix';
}

export type MixTechnique =
  | 'Harmonic Blend'
  | 'EQ Bass Swap'
  | 'Energy Lift'
  | 'Filter Sweep'
  | 'Echo Out';

export interface TransitionAnalysis {
  fromTrackId: string;
  toTrackId: string;
  overallScore: number;
  harmonicScore: number;
  bpmScore: number;
  bpmDelta: number;
  harmonicRelation: string;
  energyDelta: number;
  recommendedCrossfadeSec: number;
  technique: MixTechnique;
  cueNote: string;
}

export interface CandidateScoreBreakdown {
  trackId: string;
  totalScore: number;
  bpmScore: number;
  harmonicScore: number;
  energyScore: number;
  preferenceScore: number;
  diversityBonus: number;
  repetitionPenalty: number;
}

export interface RecommendationItem {
  track: Track;
  matchScore: number;
  harmonicCompatibility: number;
  bpmDelta: number;
  reason: string;
  streamedAt: string;
}

export interface DJCommentary {
  id: string;
  headline: string;
  script: string;
  strategy: string;
  promptUsed: string;
  createdAt: string;
  source: 'session' | 'gemini';
}

export interface CuratedMix {
  id: string;
  title: string;
  subtitle: string;
  mood: MoodTag;
  coverUrl: string;
  artZoom?: boolean;
  trackIds: string[];
}

export interface SessionState {
  currentTrack: Track;
  queue: Track[];
  history: Track[];
  historyEntries: HistoryEntry[];
  favoriteIds: string[];
  profile: AcousticProfile;
  preferences: UserPreferences;
  energyArc: EnergyArc;
  crossfadeSec: number;
  recommendations: RecommendationItem[];
  transitions: TransitionAnalysis[];
  queueBreakdowns: Record<string, CandidateScoreBreakdown>;
  commentary: DJCommentary;
  savedMixes?: SavedMixRecord[];
  streamSequence: number;
  activeListeners: number;
}

export interface EQSettings {
  lowDb: number;
  midDb: number;
  highDb: number;
  filterHz: number;
}

export interface SearchGroundingSource {
  title: string;
  uri: string;
}

export interface SearchGroundingResult {
  query: string;
  answer: string;
  sources: SearchGroundingSource[];
  searchedAt: string;
}

export interface SavedMixRecord {
  id: string;
  headline: string;
  promptUsed: string;
  script: string;
  trackIds: string[];
  createdAt: string;
}

export interface TranscribeResult {
  transcript: string;
  mimeType: string;
  transcribedAt: string;
}

