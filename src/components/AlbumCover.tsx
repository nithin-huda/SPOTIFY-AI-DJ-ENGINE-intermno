import { useState } from 'react';
import { Disc3 } from 'lucide-react';
import type { Track } from '../types/dj';

interface AlbumCoverProps {
  track: Track;
  sizeClass?: string;
  roundedClass?: string;
}

export function AlbumCover({
  track,
  sizeClass = 'w-12 h-12',
  roundedClass = 'rounded-md',
}: AlbumCoverProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !track.coverUrl) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} shrink-0 flex items-center justify-center border border-white/10 bg-gradient-to-br from-[#1C232B] to-[#0E1217]`}
        aria-label={`${track.title} album artwork`}
      >
        <Disc3 className="w-5 h-5 text-[#1DB954]/80" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} shrink-0 overflow-hidden bg-[#151920] border border-white/10`}
    >
      <img
        src={track.coverUrl}
        alt={`${track.title} by ${track.artist} cover art`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${track.artZoom ? 'scale-[1.18]' : ''}`}
      />
    </div>
  );
}
