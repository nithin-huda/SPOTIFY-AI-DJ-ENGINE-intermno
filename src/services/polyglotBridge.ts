import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AcousticProfile,
  EnergyArc,
  Track,
  TransitionAnalysis,
  UserPreferences,
} from '../types/dj';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PYTHON_BRIDGE_SCRIPT = path.resolve(
  __dirname,
  '..',
  '..',
  'services',
  'python-fastapi',
  'app',
  'cli_bridge.py',
);

function parseServiceBaseUrl(envValue: string | undefined): string | null {
  if (!envValue || !envValue.trim()) return null;
  try {
    const parsed = new URL(envValue.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getConfiguredServices(): {
  springBootUrl: string | null;
  pythonFastApiUrl: string | null;
} {
  return {
    springBootUrl: parseServiceBaseUrl(process.env.SPRING_BOOT_URL),
    pythonFastApiUrl: parseServiceBaseUrl(process.env.PYTHON_INTELLIGENCE_URL),
  };
}

function runLocalPythonBridge<T>(payload: Record<string, unknown>, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [PYTHON_BRIDGE_SCRIPT], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Python acoustic bridge timed out.'));
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Python bridge exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch (err) {
        reject(err);
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

export async function analyzeTransitionWithPython(
  fromTrack: Track,
  toTrack: Track,
): Promise<TransitionAnalysis & { engine: string }> {
  const { pythonFastApiUrl } = getConfiguredServices();
  if (pythonFastApiUrl) {
    const res = await fetch(`${pythonFastApiUrl}/api/python/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromTrack, toTrack }),
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return (await res.json()) as TransitionAnalysis & { engine: string };
    }
  }

  return runLocalPythonBridge<TransitionAnalysis & { engine: string }>({
    action: 'transition',
    fromTrack,
    toTrack,
  });
}

export async function rankRecommendationsWithPython(params: {
  catalog: Track[];
  currentTrack: Track;
  profile: AcousticProfile;
  excludeIds: string[];
  limit?: number;
}): Promise<{
  recommendations: Array<{
    trackId: string;
    title: string;
    artist: string;
    matchScore: number;
    harmonicCompatibility: number;
    bpmDelta: number;
    technique: string;
    harmonicRelation: string;
    engine: string;
  }>;
  engine: string;
}> {
  const { pythonFastApiUrl } = getConfiguredServices();
  const body = {
    catalog: params.catalog,
    currentTrack: params.currentTrack,
    profile: params.profile,
    excludeIds: params.excludeIds,
    limit: params.limit ?? 6,
  };

  if (pythonFastApiUrl) {
    const res = await fetch(`${pythonFastApiUrl}/api/python/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return (await res.json()) as {
        recommendations: Array<{
          trackId: string;
          title: string;
          artist: string;
          matchScore: number;
          harmonicCompatibility: number;
          bpmDelta: number;
          technique: string;
          harmonicRelation: string;
          engine: string;
        }>;
        engine: string;
      };
    }
  }

  return runLocalPythonBridge({
    action: 'recommendations',
    ...body,
  });
}

export async function tryGenerateQueueWithJava(params: {
  catalog: Track[];
  currentTrack: Track;
  preferences: UserPreferences;
  recentTrackIds: string[];
  favoriteIds: string[];
  length: number;
}): Promise<Track[] | null> {
  const { springBootUrl } = getConfiguredServices();
  if (!springBootUrl) return null;

  try {
    const res = await fetch(`${springBootUrl}/api/java/queue/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { queue?: Track[] };
    return Array.isArray(data.queue) && data.queue.length > 0 ? data.queue : null;
  } catch {
    return null;
  }
}

export async function tryOptimizeQueueWithJava(params: {
  currentTrack: Track;
  queue: Track[];
  energyArc: EnergyArc;
}): Promise<{ orderedQueue: Track[]; avgBefore: number; avgAfter: number } | null> {
  const { springBootUrl } = getConfiguredServices();
  if (!springBootUrl) return null;

  try {
    const res = await fetch(`${springBootUrl}/api/java/queue/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      orderedQueue?: Track[];
      avgBefore?: number;
      avgAfter?: number;
    };
    if (!Array.isArray(data.orderedQueue) || data.orderedQueue.length === 0) {
      return null;
    }
    return {
      orderedQueue: data.orderedQueue,
      avgBefore: Number(data.avgBefore ?? 0),
      avgAfter: Number(data.avgAfter ?? 0),
    };
  } catch {
    return null;
  }
}
