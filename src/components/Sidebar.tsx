import {
  Activity,
  Clock,
  Disc3,
  GitMerge,
  Heart,
  Home,
  LogOut,
  Radio,
  Search,
  Sliders,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/dj';

export type WorkspaceView =
  | 'home'
  | 'search'
  | 'studio'
  | 'transitions'
  | 'matrix'
  | 'liked'
  | 'history'
  | 'profile';

interface SidebarProps {
  user: UserProfile;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  queueCount: number;
  favoriteCount: number;
  historyCount: number;
  sseConnected: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

const PRIMARY_NAV: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'studio', label: 'AI DJ Studio', icon: Radio },
];

const ENGINE_NAV: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof GitMerge;
}> = [
  { id: 'transitions', label: 'Smart Queue', icon: GitMerge },
  { id: 'matrix', label: 'Acoustic Lab', icon: Activity },
];

const LIBRARY_NAV: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof Heart;
}> = [
  { id: 'liked', label: 'Liked Songs', icon: Heart },
  { id: 'history', label: 'Listening History', icon: Clock },
  { id: 'profile', label: 'Preferences', icon: Sliders },
];

export function Sidebar({
  user,
  activeView,
  onSelectView,
  queueCount,
  favoriteCount,
  historyCount,
  sseConnected,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}: SidebarProps) {
  const initials = user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const renderNavItem = (item: { id: WorkspaceView; label: string; icon: typeof Home }) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    const count =
      item.id === 'transitions'
        ? queueCount
        : item.id === 'liked'
          ? favoriteCount
          : item.id === 'history'
            ? historyCount
            : null;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectView(item.id);
          onCloseMobile();
        }}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
          isActive
            ? 'bg-[#181D24] text-[#F4F6F8]'
            : 'text-[#9BA3B0] hover:text-[#F4F6F8] hover:bg-white/[0.04]'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive
                ? 'text-[#1DB954]'
                : item.id === 'liked'
                  ? 'text-[#1DB954]/80'
                  : 'text-[#737C8A]'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {count !== null && (
          <span className="font-mono text-xs tabular-nums text-[#8B94A3]">
            {count}
          </span>
        )}
      </button>
    );
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#0E1115] border-r border-white/[0.08] w-60 shrink-0 select-none">
      {/* Brand Header */}
      <div className="h-14 lg:h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => {
            onSelectView('home');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left font-display text-[16px] font-bold tracking-tight text-[#F4F6F8] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] rounded"
        >
          <span className="w-7 h-7 rounded-full bg-[#1DB954] text-[#07120B] flex items-center justify-center shrink-0">
            <Disc3 className="w-4 h-4" />
          </span>
          <span>Spotify AI DJ</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Spotify Navigation */}
      <nav aria-label="Workspace views" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="space-y-1">{PRIMARY_NAV.map(renderNavItem)}</div>

        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-medium text-[#737C8A]">
            DJ Intelligence
          </div>
          {ENGINE_NAV.map(renderNavItem)}
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-medium text-[#737C8A]">
            Your Library
          </div>
          {LIBRARY_NAV.map(renderNavItem)}
        </div>
      </nav>

      {/* Account Footer + Live Stream Indicator */}
      <div className="px-3 py-3 border-t border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between gap-2 px-2">
          <button
            type="button"
            onClick={() => {
              onSelectView('profile');
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
          >
            <span className="w-8 h-8 rounded-full bg-[#1DB954]/20 border border-[#1DB954]/40 text-[#1DB954] font-display text-xs font-bold flex items-center justify-center shrink-0">
              {initials || 'DJ'}
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[#F4F6F8] truncate">
                {user.displayName}
              </span>
              <span className="block text-[11px] text-[#8B94A3] truncate">
                {user.preferences.moodPreference} · {user.preferences.minBpm}–{user.preferences.maxBpm} BPM
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 rounded-md text-[#8B94A3] hover:text-rose-300 hover:bg-white/[0.05] shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] px-2 pt-2 border-t border-white/[0.05]">
          <span className="text-[#8B94A3]">Realtime Stream</span>
          <span className="flex items-center gap-1.5 font-mono tabular-nums text-[#CBD2DC]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                sseConnected ? 'bg-[#1DB954]' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            {sseConnected ? 'Live' : 'Syncing'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex shrink-0 sticky top-0 h-[calc(100vh-76px)]">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
