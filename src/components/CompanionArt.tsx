import React from 'react';
import { X } from 'lucide-react';
import { COMPANION_STAGES, CompanionMood } from '../lib/companion';
import { CompanionStyle } from '../types';

interface CompanionArtworkProps {
  style: CompanionStyle;
  stage: number; // 0..6
  mood: CompanionMood;
  freezes?: number;
  size?: 'sm' | 'md' | 'lg';
}

const MonsterSvg: React.FC<{ stage: number; mood: CompanionMood; freezes: number }> = ({
  stage,
  mood,
  freezes
}) => {
  const isHungry = mood === 'starving' || mood === 'hungry';
  const isThriving = mood === 'thriving';

  const bgGradId = `mBg-${stage}-${mood}`;
  const bodyColor =
    stage === 0
      ? '#cbd5e1'
      : stage === 1
        ? '#34d399'
        : stage === 2
          ? '#10b981'
          : stage === 3
            ? '#0ea5e9'
            : stage === 4
              ? '#6366f1'
              : stage === 5
                ? '#f97316'
                : '#eab308';
  const bellyColor =
    stage === 0
      ? '#f1f5f9'
      : stage === 6
        ? '#fef08a'
        : stage >= 4
          ? '#e0e7ff'
          : '#d1fae5';

  return (
    <svg viewBox="0 0 120 120" className="w-full h-full select-none" aria-hidden="true">
      <defs>
        <linearGradient id={bgGradId} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={
              isThriving ? '#fef3c7' : isHungry ? '#e2e8f0' : '#dbeafe'
            }
            stopOpacity="0.95"
          />
          <stop
            offset="100%"
            stopColor={
              isThriving ? '#fde68a' : isHungry ? '#cbd5e1' : '#e0f2fe'
            }
            stopOpacity="0.85"
          />
        </linearGradient>
      </defs>

      {/* Habitat Backdrop */}
      <rect x="2" y="2" width="116" height="116" rx="22" fill={`url(#${bgGradId})`} />
      {/* Ground */}
      <ellipse cx="60" cy="102" rx="44" ry="9" fill="#94a3b8" opacity="0.28" />

      {/* Protective Shield Aura when user holds Freeze Shields and hasn't checked in yet */}
      {freezes > 0 && isHungry && (
        <circle
          cx="60"
          cy="64"
          r="46"
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          opacity="0.65"
        />
      )}

      {/* Thriving Golden Sparkles */}
      {isThriving && (
        <g className="companion-sparkle">
          <path d="M22 24 L24 18 L26 24 L32 26 L26 28 L24 34 L22 28 L16 26 Z" fill="#f59e0b" />
          <path d="M96 22 L97.5 17 L99 22 L104 23.5 L99 25 L97.5 30 L96 25 L91 23.5 Z" fill="#f59e0b" />
          <circle cx="34" cy="40" r="2.2" fill="#fb923c" />
          <circle cx="90" cy="42" r="2.2" fill="#fb923c" />
        </g>
      )}

      {/* Main Character Group */}
      <g className={isHungry ? 'companion-shiver' : 'companion-float'}>
        {stage === 0 ? (
          /* Stage 0: Concrete Mystery Egg */
          <g>
            <ellipse cx="60" cy="68" rx="26" ry="32" fill="#cbd5e1" stroke="#475569" strokeWidth="2.5" />
            <ellipse cx="54" cy="58" rx="8" ry="12" fill="#f8fafc" opacity="0.55" />
            {/* Crack Zigzag */}
            <path
              d="M42 64 L51 58 L58 66 L67 57 L77 65"
              fill="none"
              stroke="#475569"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Tiny safety helmet perched on egg */}
            <path d="M44 42 C44 31, 76 31, 76 42 Z" fill="#facc15" stroke="#a16207" strokeWidth="2" />
            <rect x="40" y="41" width="40" height="4.5" rx="2" fill="#eab308" stroke="#a16207" strokeWidth="1.5" />
            <rect x="57" y="33" width="6" height="8" rx="1.5" fill="#fef08a" />
          </g>
        ) : (
          /* Stages 1..6: Evolving Civil Engineering Dino / Dragon */
          <g>
            {/* Stage 4..6 Wings */}
            {stage >= 4 && (
              <g>
                <path
                  d="M36 62 C16 42, 12 60, 24 72 C28 74, 34 71, 38 70 Z"
                  fill={stage === 6 ? '#f59e0b' : '#818cf8'}
                  stroke="#312e81"
                  strokeWidth="2"
                />
                <path
                  d="M84 62 C104 42, 108 60, 96 72 C92 74, 86 71, 82 70 Z"
                  fill={stage === 6 ? '#f59e0b' : '#818cf8'}
                  stroke="#312e81"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* Tail */}
            <path
              d="M78 82 C92 84, 98 76, 94 68 C90 74, 84 74, 78 73 Z"
              fill={bodyColor}
              stroke="#1e293b"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Stage 3+ Dorsal Spikes / Rebar Spine */}
            {stage >= 3 && (
              <g fill={stage === 6 ? '#fef08a' : '#f59e0b'} stroke="#1e293b" strokeWidth="1.5">
                <polygon points="82,66 89,61 86,70" />
                <polygon points="86,74 93,71 89,79" />
              </g>
            )}

            {/* Feet */}
            <ellipse cx="47" cy="95" rx="8" ry="5" fill={bodyColor} stroke="#1e293b" strokeWidth="2" />
            <ellipse cx="73" cy="95" rx="8" ry="5" fill={bodyColor} stroke="#1e293b" strokeWidth="2" />

            {/* Body */}
            <ellipse
              cx="60"
              cy={stage === 1 ? 74 : 71}
              rx={stage === 1 ? 22 : stage >= 5 ? 27 : 24}
              ry={stage === 1 ? 22 : stage >= 5 ? 25 : 24}
              fill={bodyColor}
              stroke="#1e293b"
              strokeWidth="2.4"
            />
            {/* Belly */}
            <ellipse
              cx="60"
              cy="79"
              rx={stage === 1 ? 13 : 15}
              ry="13"
              fill={bellyColor}
            />

            {/* Stage 1 Eggshell Bottom Diaper */}
            {stage === 1 && (
              <path
                d="M38 78 L45 72 L52 79 L60 71 L68 79 L75 72 L82 78 C81 92, 72 97, 60 97 C48 97, 39 92, 38 78 Z"
                fill="#e2e8f0"
                stroke="#475569"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            )}

            {/* Little Arms + Civil Tool for Stage 3+ */}
            <path
              d="M39 71 C32 74, 33 81, 40 81"
              fill={bodyColor}
              stroke="#1e293b"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M81 71 C88 74, 87 81, 80 81"
              fill={bodyColor}
              stroke="#1e293b"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {stage >= 3 && stage < 6 && (
              /* Mini Rebar / Wrench held in hand */
              <g>
                <line x1="87" y1="58" x2="87" y2="82" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
                <circle cx="87" cy="56" r="4.5" fill="#94a3b8" stroke="#334155" strokeWidth="1.5" />
              </g>
            )}

            {/* Head / Face */}
            <circle cx="60" cy="52" r="20" fill={bodyColor} stroke="#1e293b" strokeWidth="2.4" />

            {/* Eyes based on mood */}
            {isThriving ? (
              <g stroke="#1e293b" strokeWidth="2.5" fill="none" strokeLinecap="round">
                <path d="M48 52 Q52 47 56 52" />
                <path d="M64 52 Q68 47 72 52" />
              </g>
            ) : isHungry ? (
              <g>
                <circle cx="51" cy="52" r="3.4" fill="#1e293b" />
                <circle cx="69" cy="52" r="3.4" fill="#1e293b" />
                <circle cx="52" cy="51" r="1.2" fill="#ffffff" />
                <circle cx="70" cy="51" r="1.2" fill="#ffffff" />
                {/* Worried eyebrows */}
                <path d="M46 46 L54 48" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
                <path d="M74 46 L66 48" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
                {/* Sweat drop */}
                <path d="M82 44 C82 44, 86 49, 86 52 C86 54.5, 84 56, 82 56 C80 56, 78 54.5, 78 52 C78 49, 82 44, 82 44 Z" fill="#38bdf8" />
              </g>
            ) : (
              <g>
                <circle cx="51" cy="51" r="3.6" fill="#1e293b" />
                <circle cx="69" cy="51" r="3.6" fill="#1e293b" />
                <circle cx="52.3" cy="49.7" r="1.4" fill="#ffffff" />
                <circle cx="70.3" cy="49.7" r="1.4" fill="#ffffff" />
              </g>
            )}

            {/* Cheeks */}
            {!isHungry && (
              <g opacity="0.55" fill="#fb7185">
                <ellipse cx="45" cy="56" rx="3.2" ry="2" />
                <ellipse cx="75" cy="56" rx="3.2" ry="2" />
              </g>
            )}

            {/* Mouth */}
            {isHungry ? (
              <path d="M55 61 Q60 57 65 61" fill="none" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
            ) : (
              <path d="M54 58 Q60 64 66 58" fill="none" stroke="#1e293b" strokeWidth="2.3" strokeLinecap="round" />
            )}

            {/* Civil Engineering Safety Hardhat (Stages 2..5) or Golden PE Crown-Helmet (Stage 6) */}
            {stage >= 2 && (
              <g>
                <path
                  d="M41 42 C41 28, 79 28, 79 42 Z"
                  fill={stage === 6 ? '#facc15' : stage >= 5 ? '#f97316' : '#facc15'}
                  stroke="#92400e"
                  strokeWidth="2"
                />
                <rect
                  x="37"
                  y="40"
                  width="46"
                  height="5"
                  rx="2.5"
                  fill={stage === 6 ? '#eab308' : '#f59e0b'}
                  stroke="#92400e"
                  strokeWidth="1.6"
                />
                <rect x="57" y="31" width="6" height="9" rx="1.5" fill="#fef9c3" />
                {stage === 6 && (
                  /* Golden Crown Star on Top */
                  <polygon
                    points="60,18 63,25 70,25 64,29 66,35 60,31 54,35 56,29 50,25 57,25"
                    fill="#fde047"
                    stroke="#b45309"
                    strokeWidth="1.4"
                  />
                )}
              </g>
            )}
          </g>
        )}
      </g>

      {/* Hungry Rumble Tag */}
      {isHungry && (
        <g>
          <rect x="6" y="8" width="42" height="19" rx="9" fill="#ef4444" />
          <text x="27" y="21" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">
            好餓!
          </text>
        </g>
      )}
    </svg>
  );
};

const BuildingSvg: React.FC<{ stage: number; mood: CompanionMood }> = ({ stage, mood }) => {
  const isIdle = mood === 'starving' || mood === 'hungry';
  const isThriving = mood === 'thriving';
  const skyId = `bSky-${stage}-${mood}`;

  return (
    <svg viewBox="0 0 120 120" className="w-full h-full select-none" aria-hidden="true">
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={isThriving ? '#1e3a8a' : isIdle ? '#cbd5e1' : '#bae6fd'}
          />
          <stop
            offset="100%"
            stopColor={isThriving ? '#f59e0b' : isIdle ? '#e2e8f0' : '#f0f9ff'}
          />
        </linearGradient>
      </defs>

      {/* Sky */}
      <rect x="2" y="2" width="116" height="116" rx="22" fill={`url(#${skyId})`} />

      {/* Sun / Stars / Overcast Cloud */}
      {isThriving ? (
        <g className="companion-sparkle">
          <circle cx="24" cy="22" r="2" fill="#fef08a" />
          <circle cx="96" cy="20" r="2.5" fill="#fef08a" />
          <circle cx="80" cy="30" r="1.5" fill="#fde047" />
          <circle cx="38" cy="32" r="1.8" fill="#ffffff" />
        </g>
      ) : isIdle ? (
        <g fill="#94a3b8" opacity="0.65">
          <ellipse cx="34" cy="26" rx="14" ry="7" />
          <ellipse cx="44" cy="24" rx="10" ry="6" />
          <text x="86" y="28" fontSize="11" fontWeight="bold" fill="#64748b">
            Zzz
          </text>
        </g>
      ) : (
        <circle cx="94" cy="24" r="9" fill="#fde047" />
      )}

      {/* Ground Base */}
      <rect x="2" y="94" width="116" height="24" rx="8" fill={stage >= 5 ? '#0284c7' : '#a16207'} opacity="0.85" />
      <rect x="2" y="94" width="116" height="6" fill={stage >= 5 ? '#38bdf8' : '#65a30d'} />

      {/* Stage-specific Civil Engineering Structure */}
      {stage === 0 && (
        /* Stage 0: Surveying Tripod & Wooden Stakes */
        <g>
          <line x1="48" y1="96" x2="58" y2="62" stroke="#334155" strokeWidth="2.5" />
          <line x1="68" y1="96" x2="58" y2="62" stroke="#334155" strokeWidth="2.5" />
          <line x1="58" y1="96" x2="58" y2="62" stroke="#475569" strokeWidth="2" />
          <rect x="52" y="55" width="13" height="8" rx="2" fill="#facc15" stroke="#854d0e" strokeWidth="1.6" />
          <circle cx="65" cy="59" r="2.2" fill="#0f172a" />
          {/* Wooden survey stakes */}
          <rect x="28" y="84" width="4" height="12" fill="#92400e" />
          <rect x="86" y="84" width="4" height="12" fill="#92400e" />
          <line x1="30" y1="86" x2="88" y2="86" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="3 2" />
        </g>
      )}

      {stage === 1 && (
        /* Stage 1: Diaphragm Wall Excavation + Excavator */
        <g>
          {/* Excavation Pit & Diaphragm Walls */}
          <rect x="24" y="94" width="72" height="18" fill="#78350f" />
          <rect x="22" y="88" width="6" height="26" fill="#64748b" />
          <rect x="92" y="88" width="6" height="26" fill="#64748b" />
          {/* Strut Bracing */}
          <line x1="28" y1="100" x2="92" y2="100" stroke="#94a3b8" strokeWidth="3" />
          {/* Cute Yellow Excavator */}
          <rect x="42" y="76" width="24" height="14" rx="3" fill="#facc15" stroke="#854d0e" strokeWidth="1.8" />
          <rect x="46" y="70" width="12" height="8" rx="2" fill="#bae6fd" stroke="#854d0e" strokeWidth="1.4" />
          <rect x="40" y="90" width="28" height="5" rx="2.5" fill="#334155" />
          <path d="M66 80 L78 68 L84 80" fill="none" stroke="#eab308" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {stage === 2 && (
        /* Stage 2: Deep Foundation Piles + Concrete Footing + Rebar Cages */
        <g>
          {/* Piles into soil */}
          <rect x="30" y="96" width="8" height="18" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
          <rect x="56" y="96" width="8" height="18" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
          <rect x="82" y="96" width="8" height="18" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
          {/* Foundation Mat */}
          <rect x="22" y="82" width="76" height="14" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
          {/* Rising Rebar Columns */}
          {[32, 58, 84].map((x) => (
            <g key={x}>
              <line x1={x} y1="82" x2={x} y2="56" stroke="#475569" strokeWidth="2" />
              <line x1={x + 6} y1="82" x2={x + 6} y2="56" stroke="#475569" strokeWidth="2" />
              <line x1={x} y1="74" x2={x + 6} y2="74" stroke="#64748b" strokeWidth="1.4" />
              <line x1={x} y1="66" x2={x + 6} y2="66" stroke="#64748b" strokeWidth="1.4" />
            </g>
          ))}
        </g>
      )}

      {stage === 3 && (
        /* Stage 3: Rising RC Frame + Tower Crane */
        <g>
          {/* RC Frame Building */}
          <rect x="26" y="48" width="52" height="48" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
          {[60, 72, 84].map((y) => (
            <line key={y} x1="26" y1={y} x2="78" y2={y} stroke="#475569" strokeWidth="2.2" />
          ))}
          {[43, 61].map((x) => (
            <line key={x} x1={x} y1="48" x2={x} y2="96" stroke="#475569" strokeWidth="2.2" />
          ))}
          {/* Tower Crane */}
          <g className={isIdle ? '' : 'companion-float'}>
            <rect x="88" y="28" width="5" height="68" fill="#f59e0b" stroke="#92400e" strokeWidth="1.2" />
            <rect x="52" y="28" width="52" height="5" fill="#facc15" stroke="#92400e" strokeWidth="1.2" />
            <line x1="60" y1="33" x2="60" y2="46" stroke="#334155" strokeWidth="1.5" />
            <rect x="55" y="44" width="10" height="5" fill="#ef4444" />
          </g>
        </g>
      )}

      {stage === 4 && (
        /* Stage 4: Modern Skyscraper Topped Out */
        <g>
          <rect x="34" y="26" width="52" height="70" rx="3" fill="#0ea5e9" stroke="#0f172a" strokeWidth="2" />
          <rect x="44" y="18" width="32" height="8" rx="1.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.6" />
          <line x1="60" y1="18" x2="60" y2="8" stroke="#0f172a" strokeWidth="2.2" />
          {/* Glowing Windows */}
          {[34, 46, 58, 70, 82].map((y) =>
            [42, 54, 66, 74].map((x) => (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width="6"
                height="7"
                rx="1"
                fill={isIdle ? '#cbd5e1' : '#fef08a'}
                opacity={isIdle ? 0.55 : 0.92}
              />
            ))
          )}
        </g>
      )}

      {stage === 5 && (
        /* Stage 5: Twin-Pylon Cable-Stayed Bridge */
        <g>
          {/* Bridge Deck */}
          <rect x="8" y="74" width="104" height="6" rx="2" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1.8" />
          {/* Twin Pylons */}
          <polygon points="34,94 38,30 42,30 46,94" fill="#f8fafc" stroke="#1e293b" strokeWidth="1.8" />
          <polygon points="74,94 78,30 82,30 86,94" fill="#f8fafc" stroke="#1e293b" strokeWidth="1.8" />
          {/* Stay Cables */}
          <g stroke={isThriving ? '#fde047' : '#cbd5e1'} strokeWidth="1.4">
            <line x1="40" y1="36" x2="14" y2="74" />
            <line x1="40" y1="44" x2="24" y2="74" />
            <line x1="40" y1="36" x2="60" y2="74" />
            <line x1="40" y1="46" x2="52" y2="74" />
            <line x1="80" y1="36" x2="60" y2="74" />
            <line x1="80" y1="46" x2="68" y2="74" />
            <line x1="80" y1="36" x2="106" y2="74" />
            <line x1="80" y1="44" x2="96" y2="74" />
          </g>
        </g>
      )}

      {stage === 6 && (
        /* Stage 6: Taipei 101-Inspired Landmark + Golden Bridge */
        <g>
          {/* 101 Stacked Bamboo Segments */}
          <polygon points="48,94 51,78 69,78 72,94" fill="#14b8a6" stroke="#0f172a" strokeWidth="1.6" />
          <polygon points="46,78 49,62 71,62 74,78" fill="#0d9488" stroke="#0f172a" strokeWidth="1.6" />
          <polygon points="48,62 51,46 69,46 72,62" fill="#14b8a6" stroke="#0f172a" strokeWidth="1.6" />
          <polygon points="50,46 53,32 67,32 70,46" fill="#2dd4bf" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="56" y="22" width="8" height="10" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="60" y1="22" x2="60" y2="10" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
          {/* Golden Bridge Span */}
          <rect x="8" y="84" width="104" height="5" fill="#facc15" stroke="#854d0e" strokeWidth="1.4" />
          <path d="M12 84 Q34 58 50 84" fill="none" stroke="#fef08a" strokeWidth="1.8" />
          <path d="M70 84 Q86 58 108 84" fill="none" stroke="#fef08a" strokeWidth="1.8" />
        </g>
      )}

      {/* Weeds when idle */}
      {isIdle && (
        <g stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d="M18 96 Q15 88 12 86" />
          <path d="M18 96 Q20 88 23 86" />
          <path d="M100 96 Q98 89 95 87" />
          <path d="M100 96 Q103 88 106 87" />
        </g>
      )}

      {isIdle && (
        <g>
          <rect x="6" y="8" width="44" height="19" rx="9" fill="#d97706" />
          <text x="28" y="21" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">
            停工中
          </text>
        </g>
      )}
    </svg>
  );
};

export const CompanionArtwork: React.FC<CompanionArtworkProps> = ({
  style,
  stage,
  mood,
  freezes = 0,
  size = 'md'
}) => {
  const dim =
    size === 'sm' ? 'w-14 h-14' : size === 'lg' ? 'w-28 h-28 sm:w-32 sm:h-32' : 'w-22 h-22 sm:w-24 sm:h-24';

  return (
    <div className={`${dim} shrink-0`}>
      {style === 'building' ? (
        <BuildingSvg stage={stage} mood={mood} />
      ) : (
        <MonsterSvg stage={stage} mood={mood} freezes={freezes} />
      )}
    </div>
  );
};

interface EvolutionGalleryModalProps {
  open: boolean;
  currentStage: number;
  currentXp: number;
  style: CompanionStyle;
  onChangeStyle: (next: CompanionStyle) => void;
  onClose: () => void;
}

export const EvolutionGalleryModal: React.FC<EvolutionGalleryModalProps> = ({
  open,
  currentStage,
  currentXp,
  style,
  onChangeStyle,
  onClose
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">養成進化圖鑑（兩種風格隨時切換）</h3>
            <p className="text-xs text-[var(--muted)]">
              目前累積 <strong className="text-[var(--fg)]">{currentXp} XP</strong> · 刷卡、盲測、清魔王題都會讓夥伴長大！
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

        {/* Live Style Switcher */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeStyle('monster')}
            className={`tap-scale py-2.5 px-3 rounded-xl border text-sm font-bold cursor-pointer transition ${
              style === 'monster'
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
            }`}
          >
            🦖 土木電子雞守護獸
          </button>
          <button
            type="button"
            onClick={() => onChangeStyle('building')}
            className={`tap-scale py-2.5 px-3 rounded-xl border text-sm font-bold cursor-pointer transition ${
              style === 'building'
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
            }`}
          >
            🏗️ 土木奇蹟建築
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {COMPANION_STAGES.map((st) => {
            const unlocked = currentStage >= st.stage;
            const isCurrent = currentStage === st.stage;
            const title = style === 'building' ? st.buildingName : st.monsterName;
            const tag = style === 'building' ? st.buildingTag : st.monsterTag;
            return (
              <div
                key={st.stage}
                className={`p-3 rounded-2xl border flex items-center gap-3 ${
                  isCurrent
                    ? 'bg-[var(--primary)]/8 border-[var(--primary)] ring-1 ring-[var(--primary)]'
                    : unlocked
                      ? 'bg-[var(--surface)] border-[var(--border)]'
                      : 'bg-[var(--surface)]/50 border-dashed border-[var(--border)] opacity-75'
                }`}
              >
                <div className={unlocked ? '' : 'grayscale opacity-75'}>
                  <CompanionArtwork
                    style={style}
                    stage={st.stage}
                    mood={isCurrent ? 'thriving' : 'happy'}
                    size="sm"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)]">
                      階段 {st.stage + 1}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-fg)]">
                        目前
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold mt-1 truncate">{title}</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug">{tag}</div>
                  <div className="text-[10px] font-mono text-[var(--muted)] mt-0.5">
                    {unlocked ? `✓ 已解鎖 (${st.minXp} XP)` : `🔒 ${st.minXp} XP 解鎖`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
