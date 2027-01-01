import React, { useState } from 'react';
import { Lock, Sparkles, X, Zap } from 'lucide-react';
import {
  COMPANION_STAGES,
  CompanionMood,
  DigimonRoute,
  normalizeCompanionRoute
} from '../lib/companion';
import { CompanionStyle } from '../types';

interface CompanionArtworkProps {
  style?: CompanionStyle;
  stage: number; // 0..5
  mood: CompanionMood;
  freezes?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  lockedSilhouette?: boolean;
  onInteract?: () => void;
}

const PARTICLE_SEEDS = [
  { left: '14%', delay: '0s', size: 3 },
  { left: '32%', delay: '0.7s', size: 4 },
  { left: '54%', delay: '1.3s', size: 3 },
  { left: '72%', delay: '0.4s', size: 4 },
  { left: '86%', delay: '1.7s', size: 3 }
];

export const CompanionArtwork: React.FC<CompanionArtworkProps> = ({
  style,
  stage,
  mood,
  freezes = 0,
  size = 'md',
  interactive = false,
  lockedSilhouette = false,
  onInteract
}) => {
  const [attacking, setAttacking] = useState(false);
  const route = normalizeCompanionRoute(style);
  const def = COMPANION_STAGES[Math.min(COMPANION_STAGES.length - 1, Math.max(0, stage))];
  const spriteUrl = route === 'knight' ? def.knightSprite : def.wolfSprite;

  const isHungry = mood === 'starving' || mood === 'hungry';
  const isThriving = mood === 'thriving';

  const dim =
    size === 'sm'
      ? 'w-16 h-16 rounded-xl'
      : size === 'xl'
        ? 'w-64 h-64 sm:w-80 sm:h-80 rounded-3xl'
        : size === 'lg'
          ? 'w-32 h-32 sm:w-36 sm:h-36 rounded-2xl'
          : 'w-26 h-26 sm:w-28 sm:h-28 rounded-2xl';

  const borderGlow = lockedSilhouette
    ? 'border-slate-600/60'
    : isThriving
      ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.45)]'
      : isHungry
        ? 'border-amber-500/70 shadow-[0_0_12px_rgba(245,158,11,0.28)]'
        : 'border-cyan-400/80 shadow-[0_0_16px_rgba(34,211,238,0.35)]';

  const triggerInteract = () => {
    if (!interactive || lockedSilhouette) return;
    setAttacking(false);
    window.requestAnimationFrame(() => {
      setAttacking(true);
      onInteract?.();
    });
    window.setTimeout(() => setAttacking(false), 580);
  };

  return (
    <div
      onClick={triggerInteract}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerInteract();
              }
            }
          : undefined
      }
      title={interactive ? '點我互動！觸發數碼必殺技打氣' : undefined}
      className={`relative ${dim} shrink-0 overflow-hidden bg-[#071121] border-2 ${borderGlow} select-none ${
        interactive ? 'cursor-pointer active:scale-95 transition-transform' : ''
      }`}
    >
      {/* Animated Pixel Sprite */}
      <img
        src={spriteUrl}
        alt={route === 'knight' ? def.knightName : def.wolfName}
        draggable={false}
        className={`w-full h-full object-cover pixel-crisp ${
          lockedSilhouette
            ? 'brightness-0 contrast-200 opacity-50 scale-95'
            : attacking
              ? 'digimon-attack'
              : isHungry
                ? 'digimon-hungry'
                : 'digimon-breath'
        }`}
      />

      {/* Subtle Vital-Bracelet CRT Scanlines */}
      <div className="pointer-events-none absolute inset-0 vpet-scanlines" />

      {/* Rising Cyber Pixel Data Particles (Active / Thriving) */}
      {!lockedSilhouette && !isHungry && size !== 'sm' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {PARTICLE_SEEDS.map((p, i) => (
            <span
              key={i}
              className={`data-particle absolute bottom-2 block ${
                isThriving ? 'bg-amber-300' : 'bg-cyan-300'
              }`}
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                animationDelay: p.delay,
                boxShadow: isThriving
                  ? '0 0 6px rgba(251,191,36,0.95)'
                  : '0 0 6px rgba(34,211,238,0.95)'
              }}
            />
          ))}
        </div>
      )}

      {/* Interactive Energy Slash Overlay on Tap */}
      {attacking && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="digimon-slash w-[130%] h-2.5 rounded-full"
            style={{
              background:
                route === 'knight'
                  ? 'linear-gradient(90deg, transparent, #fde047, #38bdf8, transparent)'
                  : 'linear-gradient(90deg, transparent, #67e8f9, #ffffff, transparent)',
              boxShadow: '0 0 14px rgba(56,189,248,0.95)'
            }}
          />
        </div>
      )}

      {/* Shield Ring Badge if user has Freeze Shields while hungry */}
      {!lockedSilhouette && isHungry && freezes > 0 && size !== 'sm' && (
        <span className="pointer-events-none absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-sky-500/85 text-white text-[9px] font-bold">
          🛡️ 護盾
        </span>
      )}

      {/* Low-Energy Pixel Badge */}
      {!lockedSilhouette && isHungry && size !== 'sm' && (
        <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-rose-500/90 text-white text-[9px] font-bold animate-pulse">
          LOW ⚡
        </span>
      )}

      {/* Thriving Golden Spark Badge */}
      {!lockedSilhouette && isThriving && size !== 'sm' && (
        <span className="pointer-events-none absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[9px] font-extrabold">
          <Sparkles className="w-2.5 h-2.5" /> MAX
        </span>
      )}

      {/* Tap Hint on Interactive Stage */}
      {interactive && !lockedSilhouette && size !== 'sm' && (
        <span className="pointer-events-none absolute bottom-1 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/55 text-cyan-200 text-[9px] font-semibold">
          <Zap className="w-2.5 h-2.5" /> 點我
        </span>
      )}

      {/* Locked Silhouette Overlay */}
      {lockedSilhouette && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-950/35">
          <Lock className="w-5 h-5 text-cyan-300/80" />
        </div>
      )}
    </div>
  );
};

interface EvolutionGalleryModalProps {
  open: boolean;
  wolfXp: number;
  knightXp: number;
  route: DigimonRoute;
  onChangeRoute: (next: DigimonRoute) => void;
  onClose: () => void;
}

export const EvolutionGalleryModal: React.FC<EvolutionGalleryModalProps> = ({
  open,
  wolfXp,
  knightXp,
  route,
  onChangeRoute,
  onClose
}) => {
  const [zoomStage, setZoomStage] = useState<number | null>(null);
  if (!open) return null;

  const activeXp = route === 'knight' ? knightXp : wolfXp;
  let currentStage = 0;
  for (let i = COMPANION_STAGES.length - 1; i >= 0; i--) {
    if (activeXp >= COMPANION_STAGES[i].minXp) {
      currentStage = i;
      break;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 overflow-y-auto overflow-x-hidden">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">雙軌數碼進化圖鑑（32-bit 像素）</h3>
            <p className="text-xs text-[var(--muted)]">
              {route === 'wolf' ? (
                <>
                  🐺 蒼狼戰系（專吃<strong className="text-[var(--fg)]">計算盲測</strong>）：目前{' '}
                  <strong className="text-[var(--fg)] tabular-nums">{wolfXp} XP</strong>
                </>
              ) : (
                <>
                  🛡️ 皇家聖騎（專吃<strong className="text-[var(--fg)]">閃卡／施工／測量</strong>）：目前{' '}
                  <strong className="text-[var(--fg)] tabular-nums">{knightXp} XP</strong>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dual Route Switcher */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeRoute('wolf')}
            className={`tap-scale py-2 px-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition ${
              route === 'wolf'
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
            }`}
          >
            🐺 蒼狼戰系 ({wolfXp} XP)
          </button>
          <button
            type="button"
            onClick={() => onChangeRoute('knight')}
            className={`tap-scale py-2 px-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition ${
              route === 'knight'
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
            }`}
          >
            🛡️ 皇家聖騎 ({knightXp} XP)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {COMPANION_STAGES.map((st) => {
            const unlocked = currentStage >= st.stage;
            const isCurrent = currentStage === st.stage;
            const title = route === 'knight' ? st.knightName : st.wolfName;
            const tag = route === 'knight' ? st.knightTag : st.wolfTag;
            return (
              <div
                key={st.stage}
                onClick={unlocked ? () => setZoomStage(st.stage) : undefined}
                title={unlocked ? '點擊放大欣賞角色' : undefined}
                className={`p-3 rounded-2xl border flex items-center gap-3 transition ${
                  unlocked ? 'cursor-pointer hover:border-[var(--primary)]' : ''
                } ${
                  isCurrent
                    ? 'bg-[var(--primary)]/8 border-[var(--primary)] ring-1 ring-[var(--primary)]'
                    : unlocked
                      ? 'bg-[var(--surface)] border-[var(--border)]'
                      : 'bg-[var(--surface)]/50 border-dashed border-[var(--border)]'
                }`}
              >
                <CompanionArtwork
                  style={route}
                  stage={st.stage}
                  mood={isCurrent ? 'thriving' : 'happy'}
                  size="sm"
                  lockedSilhouette={!unlocked}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)]">
                      {st.rankLabel}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-fg)]">
                        目前型態
                      </span>
                    )}
                    {unlocked && (
                      <span className="text-[10px] text-[var(--primary)] font-semibold ml-auto">
                        🔍 放大
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold mt-1 truncate">
                    {unlocked ? title : '？？？'}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug">
                    {unlocked
                      ? tag
                      : route === 'wolf'
                        ? '多刷計算盲測累積 XP 解鎖！'
                        : '多刷施工／測量閃卡解鎖！'}
                  </div>
                  <div className="text-[10px] font-mono text-[var(--muted)] mt-0.5">
                    {unlocked ? `✓ 已解鎖 (${st.minXp} XP)` : `🔒 ${st.minXp} XP 解鎖`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {zoomStage !== null && (
        <CompanionZoomModal
          open
          route={route}
          stage={zoomStage}
          mood={currentStage === zoomStage ? 'thriving' : 'happy'}
          xp={route === 'knight' ? knightXp : wolfXp}
          onClose={() => setZoomStage(null)}
        />
      )}
    </div>
  );
};

interface CompanionZoomModalProps {
  open: boolean;
  route: DigimonRoute;
  stage: number;
  mood: CompanionMood;
  freezes?: number;
  xp?: number;
  nextRankLabel?: string | null;
  xpToNext?: number;
  battleCry?: string;
  onInteract?: () => void;
  onClose: () => void;
}

export const CompanionZoomModal: React.FC<CompanionZoomModalProps> = ({
  open,
  route,
  stage,
  mood,
  freezes = 0,
  xp,
  nextRankLabel,
  xpToNext,
  battleCry,
  onInteract,
  onClose
}) => {
  if (!open) return null;
  const def = COMPANION_STAGES[Math.min(COMPANION_STAGES.length - 1, Math.max(0, stage))];
  const name = route === 'knight' ? def.knightName : def.wolfName;
  const tag = route === 'knight' ? def.knightTag : def.wolfTag;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[var(--card)] border border-[var(--border)] p-5 sm:p-6 flex flex-col items-center text-center gap-3.5 shadow-2xl relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="關閉放大視窗"
          className="absolute top-3.5 right-3.5 p-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)]">
            {def.rankLabel}
          </span>
          <span className="text-xs font-bold text-[var(--muted)]">
            {route === 'knight' ? '🛡️ 皇家聖騎系' : '🐺 蒼狼戰系'}
          </span>
        </div>

        <CompanionArtwork
          style={route}
          stage={stage}
          mood={mood}
          freezes={freezes}
          size="xl"
          interactive
          onInteract={onInteract}
        />

        <div className="space-y-1">
          <h3 className="text-xl font-black tracking-tight">{name}</h3>
          <p className="text-xs text-[var(--muted)] leading-relaxed">{tag}</p>
        </div>

        {battleCry && (
          <div className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)]">
            💬 {battleCry}
          </div>
        )}

        {typeof xp === 'number' && (
          <div className="text-xs font-mono text-[var(--muted)]">
            目前累積 <strong className="text-[var(--fg)]">{xp} XP</strong>
            {nextRankLabel && typeof xpToNext === 'number'
              ? ` · 距「${nextRankLabel}」還差 ${xpToNext} XP`
              : ' · 🏆 最高階型態'}
          </div>
        )}

        <p className="text-[11px] text-[var(--muted)]">點擊角色可互動觸發攻擊動畫 · 點背景關閉</p>
      </div>
    </div>
  );
};
