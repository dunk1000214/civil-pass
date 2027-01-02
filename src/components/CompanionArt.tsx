import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, X, Zap } from 'lucide-react';
import {
  COMPANION_STAGES,
  CompanionMood,
  DigimonRoute,
  normalizeCompanionRoute
} from '../lib/companion';
import { CompanionStyle } from '../types';

export type CompanionActionKind = 'idle' | 'attack' | 'happy' | 'shield' | 'walk' | 'hop' | 'look';

interface CompanionArtworkProps {
  style?: CompanionStyle;
  stage: number; // 0..5
  mood: CompanionMood;
  freezes?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  lockedSilhouette?: boolean;
  /** Enables autonomous V-Pet idle behaviors (walking around, hopping, looking around) */
  ambientLife?: boolean;
  externalAction?: CompanionActionKind;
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
  ambientLife = false,
  externalAction = 'idle',
  onInteract
}) => {
  const [attacking, setAttacking] = useState(false);
  const [idleAction, setIdleAction] = useState<'idle' | 'walk' | 'hop' | 'look'>('idle');
  const route = normalizeCompanionRoute(style);
  const def = COMPANION_STAGES[Math.min(COMPANION_STAGES.length - 1, Math.max(0, stage))];
  const spriteUrl = route === 'knight' ? def.knightSprite : def.wolfSprite;

  const isHungry = mood === 'starving' || mood === 'hungry';
  const isThriving = mood === 'thriving';

  // Autonomous V-Pet preset motion loop: periodically walk around, hop, or look around!
  useEffect(() => {
    if (!ambientLife || lockedSilhouette) return;
    let alive = true;
    let nextTimer: number | null = null;
    let resetTimer: number | null = null;

    const scheduleNext = (delayMs: number) => {
      nextTimer = window.setTimeout(() => {
        if (!alive) return;
        const moves: Array<{ kind: 'walk' | 'hop' | 'look'; dur: number }> = [
          { kind: 'walk', dur: 2850 },
          { kind: 'hop', dur: 760 },
          { kind: 'look', dur: 1550 }
        ];
        const pick = moves[Math.floor(Math.random() * moves.length)];
        setIdleAction(pick.kind);
        resetTimer = window.setTimeout(() => {
          if (!alive) return;
          setIdleAction('idle');
          scheduleNext(2200 + Math.floor(Math.random() * 2000));
        }, pick.dur);
      }, delayMs);
    };

    scheduleNext(1400);
    return () => {
      alive = false;
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (resetTimer !== null) window.clearTimeout(resetTimer);
    };
  }, [ambientLife, lockedSilhouette, stage, route]);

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

  const effectiveAction: CompanionActionKind =
    externalAction !== 'idle' ? externalAction : attacking ? 'attack' : idleAction;

  const activeAnimClass = lockedSilhouette
    ? 'brightness-0 contrast-200 opacity-50 scale-95'
    : effectiveAction === 'happy'
      ? 'digimon-happy'
      : effectiveAction === 'attack'
        ? 'digimon-attack'
        : effectiveAction === 'walk'
          ? 'digimon-walk'
          : effectiveAction === 'hop'
            ? 'digimon-hop'
            : effectiveAction === 'look'
              ? 'digimon-look'
              : isHungry
                ? 'digimon-hungry'
                : 'digimon-breath';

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
        className={`w-full h-full object-cover pixel-crisp ${activeAnimClass}`}
      />

      {/* Glowing Shield Barrier Pulse */}
      {externalAction === 'shield' && !lockedSilhouette && (
        <div className="pointer-events-none absolute inset-2 rounded-2xl border-4 border-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.85)] digimon-shield-ring" />
      )}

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
  const [action, setAction] = useState<CompanionActionKind>('idle');
  const [localBubble, setLocalBubble] = useState<string>('');
  const [bursts, setBursts] = useState<Array<{ id: number; emoji: string; left: string }>>([]);

  if (!open) return null;
  const def = COMPANION_STAGES[Math.min(COMPANION_STAGES.length - 1, Math.max(0, stage))];
  const name = route === 'knight' ? def.knightName : def.wolfName;
  const tag = route === 'knight' ? def.knightTag : def.wolfTag;

  const fireAction = (kind: 'attack' | 'happy' | 'shield' | 'walk' | 'hop') => {
    setAction('idle');
    onInteract?.();

    const pool =
      kind === 'happy' || kind === 'hop'
        ? [
            `❤️ ${name} 開心原地跳了兩下：「今天刷一題我就陪你衝上榜！」`,
            `✨ 摸頭能量 +100%！「有你在，土木技師這關一定過！」`,
            `🍖 充飽電了！「休息 5 分鐘，待會一起秒殺下一題！」`
          ]
        : kind === 'walk'
          ? [
              `🐾 ${name} 在基地巡邏中：「公式都準備好了嗎？我隨時可以出戰！」`,
              `👀 四處張望巡視領地中…「今天也要守住連續天數！」`
            ]
          : kind === 'shield'
            ? [
                `🛡️ 數碼防禦展開！「今天把公式地雷全部擋在考場外！」`,
                `💠 專注護盾啟動！「不管工作多累，今晚守住 1 題就穩贏！」`
              ]
            : route === 'knight'
              ? [
                  `⚡ 聖光檢核斬！「背科關鍵字全部烙印進大腦！」`,
                  `🔥 皇家裁決！「施工與測量今天一分都不放過！」`
                ]
              : [
                  `⚡ 蒼藍極限衝擊！「算式 SOP 全開，一題 5 分鐘秒殺！」`,
                  `🔥 數據狼爪！「RC、鋼構、大地全部化作進化能量！」`
                ];
    setLocalBubble(pool[Math.floor(Math.random() * pool.length)]);

    const emojis =
      kind === 'happy' || kind === 'hop'
        ? ['❤️', '✨', '🌟']
        : kind === 'walk'
          ? ['🐾', '✨']
          : kind === 'shield'
            ? ['🛡️', '💠', '✨']
            : ['⚡', '🔥', '💥'];
    const baseId = Date.now() + Math.random();
    const nextBursts = emojis.map((em, idx) => ({
      id: baseId + idx,
      emoji: em,
      left: `${28 + idx * 22 + Math.round((Math.random() - 0.5) * 10)}%`
    }));
    setBursts((prev) => [...prev.slice(-6), ...nextBursts]);

    const dur = kind === 'walk' ? 2850 : 750;
    window.requestAnimationFrame(() => setAction(kind));
    window.setTimeout(() => setAction('idle'), dur);
    window.setTimeout(() => {
      const ids = new Set(nextBursts.map((b) => b.id));
      setBursts((prev) => prev.filter((b) => !ids.has(b.id)));
    }, 900);
  };

  const handleSpriteTap = () => {
    const kinds: Array<'happy' | 'attack' | 'shield' | 'walk'> = [
      'happy',
      'attack',
      'shield',
      'walk'
    ];
    fireAction(kinds[Math.floor(Math.random() * kinds.length)]);
  };

  const displayBubble = localBubble || battleCry;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[var(--card)] border border-[var(--border)] p-5 sm:p-6 flex flex-col items-center text-center gap-3 shadow-2xl relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="關閉放大視窗"
          className="absolute top-3.5 right-3.5 p-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)]">
            {def.rankLabel}
          </span>
          <span className="text-xs font-bold text-[var(--muted)]">
            {route === 'knight' ? '🛡️ 皇家聖騎系' : '🐺 蒼狼戰系'}
          </span>
        </div>

        <div className="relative flex items-center justify-center">
          <CompanionArtwork
            style={route}
            stage={stage}
            mood={mood}
            freezes={freezes}
            size="xl"
            interactive
            ambientLife
            externalAction={action}
            onInteract={handleSpriteTap}
          />
          {bursts.map((b) => (
            <span
              key={b.id}
              style={{ left: b.left, top: '42%' }}
              className="pointer-events-none absolute text-2xl digimon-float-burst z-20"
            >
              {b.emoji}
            </span>
          ))}
        </div>

        <div className="space-y-0.5">
          <h3 className="text-xl font-black tracking-tight">{name}</h3>
          <p className="text-xs text-[var(--muted)] leading-relaxed">{tag}</p>
        </div>

        {/* Interactive Action Buttons */}
        <div className="w-full grid grid-cols-3 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => fireAction('happy')}
            className="tap-scale py-2 px-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            🍖 摸頭打氣
          </button>
          <button
            type="button"
            onClick={() => fireAction('attack')}
            className="tap-scale py-2 px-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
          >
            ⚡ 必殺演練
          </button>
          <button
            type="button"
            onClick={() => fireAction('shield')}
            className="tap-scale py-2 px-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-xs font-bold text-cyan-700 dark:text-cyan-300 cursor-pointer"
          >
            🛡️ 護盾充能
          </button>
        </div>

        {displayBubble && (
          <div className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)] leading-relaxed">
            {displayBubble}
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

        <p className="text-[11px] text-[var(--muted)]">角色會自主散步／跳躍，點擊也可互動 · 點背景關閉</p>
      </div>
    </div>
  );
};
