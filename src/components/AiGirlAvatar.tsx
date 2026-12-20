import { useEffect, useState } from 'react';

interface AiGirlAvatarProps {
  isSpeaking: boolean;
  isPaused?: boolean;
  size?: 'sm' | 'md';
}

export function AiGirlAvatar({ isSpeaking, isPaused = false, size = 'md' }: AiGirlAvatarProps) {
  const active = isSpeaking && !isPaused;
  const [mouthPhase, setMouthPhase] = useState(0);
  const [blinking, setBlinking] = useState(false);

  // Subtle eye blink loop (respecting reduced motion via simple state toggle)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 160);
    }, 3800);
    return () => window.clearInterval(timer);
  }, []);

  // Mouth + waveform animation frame cadence when speaking
  useEffect(() => {
    if (!active) {
      setMouthPhase(0);
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setMouthPhase(1);
      return;
    }

    const timer = window.setInterval(() => {
      setMouthPhase((p) => (p + 1) % 4);
    }, 150);
    return () => window.clearInterval(timer);
  }, [active]);

  const dimClass = size === 'sm' ? 'h-16 w-16' : 'h-20 w-20';
  const mouthPaths = [
    'M43 59 Q50 63 57 59',
    'M43 58 Q50 65 57 58 Q50 61 43 58 Z',
    'M42 58 Q50 68 58 58 Q50 62 42 58 Z',
    'M44 59 Q50 64 56 59 Q50 61 44 59 Z',
  ];
  const barHeights = active
    ? [
        8 + ((mouthPhase + 0) % 3) * 5,
        14 + ((mouthPhase + 1) % 3) * 4,
        18 - ((mouthPhase + 2) % 3) * 4,
        12 + ((mouthPhase + 1) % 3) * 5,
        9 + (mouthPhase % 3) * 4,
      ]
    : [6, 8, 10, 8, 6];

  return (
    <div
      data-testid="ai-girl-avatar"
      data-speaking={active ? 'true' : 'false'}
      className="flex flex-col items-center gap-2"
    >
      <div
        className={`relative flex ${dimClass} items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-1 shadow-sm ring-1 transition-all duration-300 dark:from-emerald-950/80 dark:via-[#111A15] dark:to-[#0B130F] ${
          active
            ? 'ring-2 ring-[#10B981] shadow-[0_0_20px_rgba(16,185,129,0.28)]'
            : 'ring-emerald-200/80 dark:ring-emerald-900/60'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-2xl border border-emerald-400/50 motion-safe:animate-pulse"
          />
        )}

        <svg
          viewBox="0 0 100 100"
          className="h-full w-full"
          role="img"
          aria-label="LabelSense AI female audio guide avatar"
        >
          <defs>
            <linearGradient id="lsHairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#064E3B" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
            <linearGradient id="lsShirtGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#059669" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>

          {/* Back hair */}
          <path
            d="M24 44 C22 20, 40 12, 50 12 C60 12, 78 20, 76 44 L79 72 C79 77, 73 80, 68 78 L32 78 C27 80, 21 77, 21 72 Z"
            fill="url(#lsHairGrad)"
          />

          {/* Shoulders / collar */}
          <path
            d="M22 92 C24 76, 36 72, 50 72 C64 72, 76 76, 78 92 Z"
            fill="url(#lsShirtGrad)"
          />
          <path d="M42 72 L50 82 L58 72 Z" fill="#ECFDF5" />

          {/* Neck */}
          <rect x="44" y="64" width="12" height="12" rx="5" fill="#F4C7A5" />

          {/* Face */}
          <ellipse cx="50" cy="46" rx="19" ry="22" fill="#FAD4B8" />

          {/* Subtle blush */}
          <ellipse cx="38" cy="52" rx="3.4" ry="1.8" fill="#F29C8F" opacity="0.45" />
          <ellipse cx="62" cy="52" rx="3.4" ry="1.8" fill="#F29C8F" opacity="0.45" />

          {/* Side swept bangs */}
          <path
            d="M30 40 C31 24, 45 19, 58 21 C67 23, 71 31, 70 40 C64 31, 56 28, 49 30 C41 32, 35 36, 30 40 Z"
            fill="url(#lsHairGrad)"
          />

          {/* Headset mic accent */}
          <path
            d="M29 45 C29 30, 71 30, 71 45"
            fill="none"
            stroke="#10B981"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <rect x="26" y="42" width="4.5" height="9" rx="2.2" fill="#059669" />
          <rect x="69.5" y="42" width="4.5" height="9" rx="2.2" fill="#059669" />
          <path
            d="M28 50 Q31 59 42 60"
            fill="none"
            stroke="#047857"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="42.5" cy="60" r="1.8" fill="#064E3B" />

          {/* Eyes */}
          {blinking ? (
            <>
              <path
                d="M38 45 Q41.5 47 45 45"
                fill="none"
                stroke="#1E293B"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M55 45 Q58.5 47 62 45"
                fill="none"
                stroke="#1E293B"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <circle cx="41.5" cy="45" r="2.7" fill="#1E293B" />
              <circle cx="58.5" cy="45" r="2.7" fill="#1E293B" />
              <circle cx="42.3" cy="44.1" r="0.9" fill="#FFFFFF" />
              <circle cx="59.3" cy="44.1" r="0.9" fill="#FFFFFF" />
            </>
          )}

          {/* Eyebrows */}
          <path
            d="M37.5 39.5 Q41.5 37.8 45 39.5"
            fill="none"
            stroke="#064E3B"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M55 39.5 Q58.5 37.8 62.5 39.5"
            fill="none"
            stroke="#064E3B"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Nose */}
          <path
            d="M50 47 Q51.4 51 49.5 52.5"
            fill="none"
            stroke="#D99B78"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Animated mouth */}
          <path
            d={mouthPaths[active ? mouthPhase : 0]}
            fill={active && mouthPhase > 0 ? '#B91C1C' : 'none'}
            stroke="#9A3412"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Live Waveform */}
      <div
        className="flex h-5 items-end justify-center gap-1"
        aria-hidden="true"
        data-testid="ai-girl-waveform"
      >
        {barHeights.map((h, idx) => (
          <span
            key={idx}
            className={`w-1 rounded-full transition-all duration-150 ${
              active
                ? 'bg-[#10B981] dark:bg-emerald-400'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
            style={{ height: `${h}px` }}
          />
        ))}
      </div>
    </div>
  );
}
