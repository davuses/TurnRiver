import type { BotId } from '../../data/botsAndVenues';

export interface BotAvatarProps {
  id: BotId | 'hero' | 'friend';
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  folded?: boolean;
  eliminated?: boolean;
  accentColor?: string;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-8 h-8',
  sm: 'w-10 h-10',
  md: 'w-12 h-12 sm:w-14 sm:h-14',
  lg: 'w-16 h-16 sm:w-20 sm:h-20',
};

interface AvatarVisualSpec {
  bgFrom: string;
  bgTo: string;
  skin: string;
  hair: string;
  shirt: string;
  accent: string;
  accessory?: 'cowboy' | 'glasses' | 'shades' | 'hoops' | 'headphones' | 'tux' | 'hero' | 'friend';
  beard?: boolean;
}

const AVATAR_SPECS: Record<BotId | 'hero' | 'friend', AvatarVisualSpec> = {
  sam: {
    bgFrom: '#1C3F36',
    bgTo: '#0D1E1B',
    skin: '#F0BD99',
    hair: '#5B3A24',
    shirt: '#4A6B42',
    accent: '#34D399',
  },
  tex: {
    bgFrom: '#4A3118',
    bgTo: '#1E140B',
    skin: '#E0A882',
    hair: '#8E8B88',
    shirt: '#263B59',
    accent: '#F59E0B',
    accessory: 'cowboy',
    beard: true,
  },
  mei: {
    bgFrom: '#163A38',
    bgTo: '#0B1A1C',
    skin: '#F5CEB2',
    hair: '#191D26',
    shirt: '#147A5E',
    accent: '#10B981',
    accessory: 'glasses',
  },
  rico: {
    bgFrom: '#4D1928',
    bgTo: '#1E0B12',
    skin: '#D69A72',
    hair: '#1D1819',
    shirt: '#B5263E',
    accent: '#F43F5E',
    accessory: 'shades',
  },
  nora: {
    bgFrom: '#3B1F4E',
    bgTo: '#170E22',
    skin: '#8D5534',
    hair: '#1A1318',
    shirt: '#6B2D82',
    accent: '#C084FC',
    accessory: 'hoops',
  },
  viktor: {
    bgFrom: '#19324A',
    bgTo: '#0B1624',
    skin: '#EBC2A4',
    hair: '#7A8699',
    shirt: '#1E293B',
    accent: '#38BDF8',
  },
  chloe: {
    bgFrom: '#1E2D52',
    bgTo: '#0D1426',
    skin: '#F7D4BC',
    hair: '#221D2E',
    shirt: '#314D8C',
    accent: '#60A5FA',
    accessory: 'headphones',
  },
  ace: {
    bgFrom: '#463518',
    bgTo: '#161210',
    skin: '#E8B896',
    hair: '#CBD5E1',
    shirt: '#161210',
    accent: '#D9B36C',
    accessory: 'tux',
  },
  hero: {
    bgFrom: '#2F241A',
    bgTo: '#161210',
    skin: '#F2C29E',
    hair: '#3A281E',
    shirt: '#C82337',
    accent: '#D9B36C',
    accessory: 'hero',
  },
  friend: {
    bgFrom: '#26211D',
    bgTo: '#161210',
    skin: '#EAB996',
    hair: '#2D2733',
    shirt: '#2E4C7D',
    accent: '#D9B36C',
    accessory: 'friend',
  },
};

export function BotAvatar({
  id,
  name,
  size = 'md',
  active = false,
  folded = false,
  eliminated = false,
  accentColor,
  className = '',
}: BotAvatarProps) {
  const spec = AVATAR_SPECS[id] ?? AVATAR_SPECS.friend;
  const ringColor = accentColor ?? spec.accent;
  const gradId = `av-bg-${id}-${size}`;

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-full relative shrink-0 overflow-hidden select-none transition-[opacity,box-shadow] duration-200 bg-[#161210] ${
        active ? 'animate-turn-halo' : 'ring-1 ring-[#D9B36C]/35 shadow-md'
      } ${eliminated ? 'opacity-35 grayscale' : folded ? 'opacity-45 grayscale-[60%]' : ''} ${className}`}
      style={
        active
          ? undefined
          : eliminated
            ? { boxShadow: '0 0 0 1px rgba(217, 66, 84, 0.35), 0 4px 10px rgba(5,3,2,0.5)' }
            : { boxShadow: `0 0 0 2px ${ringColor}55, 0 6px 14px rgba(5,3,2,0.55)` }
      }
      aria-label={name}
      role="img"
    >
      <svg viewBox="0 0 96 96" className="w-full h-full block" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="35%" cy="25%" r="80%">
            <stop offset="0%" stopColor={spec.bgFrom} />
            <stop offset="100%" stopColor={spec.bgTo} />
          </radialGradient>
        </defs>

        {/* Backdrop with subtle rim glow */}
        <rect width="96" height="96" fill={`url(#${gradId})`} />
        <circle cx="48" cy="40" r="34" fill={ringColor} opacity="0.14" />

        {/* Shoulders & outfit */}
        <path d="M12 96 C14 72 28 64 48 64 C68 64 82 72 84 96 Z" fill={spec.shirt} />
        {spec.accessory === 'tux' && (
          <>
            <path d="M38 66 L48 84 L58 66 Z" fill="#F5EFE6" />
            <path d="M44 72 L48 76 L52 72 L48 68 Z" fill="#D9B36C" />
          </>
        )}
        {spec.accessory === 'headphones' && (
          <path d="M30 68 C36 76 60 76 66 68" stroke="#60A5FA" strokeWidth="5" fill="none" strokeLinecap="round" />
        )}

        {/* Neck */}
        <rect x="41" y="54" width="14" height="14" rx="5" fill={spec.skin} />

        {/* Hair back layer for longer styles */}
        {id === 'mei' && <path d="M24 44 C24 22 72 22 72 44 L70 58 L26 58 Z" fill={spec.hair} />}
        {id === 'chloe' && <path d="M25 46 C25 22 71 22 71 46 L72 60 L24 60 Z" fill={spec.hair} />}
        {id === 'nora' && (
          <>
            <circle cx="48" cy="20" r="13" fill={spec.hair} />
            <circle cx="29" cy="48" r="5" fill="none" stroke="#D9B36C" strokeWidth="2.5" />
            <circle cx="67" cy="48" r="5" fill="none" stroke="#D9B36C" strokeWidth="2.5" />
          </>
        )}

        {/* Head */}
        <ellipse cx="48" cy="42" rx="19" ry="21" fill={spec.skin} />

        {/* Hair top */}
        {spec.accessory !== 'cowboy' && (
          <path
            d={
              id === 'sam'
                ? 'M28 38 C28 19 68 19 68 38 C64 29 56 26 48 27 C40 26 32 29 28 38 Z'
                : id === 'viktor' || id === 'ace'
                ? 'M29 36 C30 20 66 20 67 36 C61 28 35 28 29 36 Z'
                : 'M28 38 C28 18 68 18 68 38 C62 30 34 30 28 38 Z'
            }
            fill={spec.hair}
          />
        )}

        {/* Cowboy hat for Tex */}
        {spec.accessory === 'cowboy' && (
          <>
            <ellipse cx="48" cy="28" rx="34" ry="7" fill="#B5834B" />
            <path d="M30 27 C32 12 42 10 48 13 C54 10 64 12 66 27 Z" fill="#C9965B" />
            <path d="M30 25 Q48 29 66 25" stroke="#5C3B1E" strokeWidth="3.2" fill="none" />
          </>
        )}

        {/* Eyes & expression */}
        {spec.accessory === 'shades' ? (
          <>
            <rect x="33" y="36" width="13" height="8" rx="3" fill="#F59E0B" stroke="#1E1B18" strokeWidth="2" />
            <rect x="50" y="36" width="13" height="8" rx="3" fill="#F59E0B" stroke="#1E1B18" strokeWidth="2" />
            <line x1="46" y1="39" x2="50" y2="39" stroke="#1E1B18" strokeWidth="2" />
          </>
        ) : (
          <>
            <circle cx="40.5" cy="40" r="2.3" fill="#18202C" />
            <circle cx="55.5" cy="40" r="2.3" fill="#18202C" />
            <path d="M36 35 Q40.5 33 44 35" stroke={spec.hair} strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M52 35 Q55.5 33 60 35" stroke={spec.hair} strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        )}

        {/* Glasses for Mei */}
        {spec.accessory === 'glasses' && (
          <>
            <rect x="33" y="35" width="13" height="9" rx="3" fill="rgba(255,255,255,0.12)" stroke="#CBD5E1" strokeWidth="1.8" />
            <rect x="50" y="35" width="13" height="9" rx="3" fill="rgba(255,255,255,0.12)" stroke="#CBD5E1" strokeWidth="1.8" />
            <line x1="46" y1="39" x2="50" y2="39" stroke="#CBD5E1" strokeWidth="1.8" />
          </>
        )}

        {/* Beard for Tex */}
        {spec.beard && (
          <path d="M31 46 C32 61 64 61 65 46 C59 53 37 53 31 46 Z" fill="#7D7B78" opacity="0.9" />
        )}

        {/* Smile / smirk */}
        <path
          d={
            id === 'viktor'
              ? 'M42 52 L54 51'
              : id === 'sam' || id === 'hero'
              ? 'M40 50 Q48 57 56 50'
              : 'M42 51 Q48 55 55 50'
          }
          stroke="#4E2A1F"
          strokeWidth="2.3"
          fill="none"
          strokeLinecap="round"
        />

        {/* Hero golden star badge */}
        {spec.accessory === 'hero' && (
          <circle cx="76" cy="76" r="10" fill="#D9B36C" stroke="#0D0B0A" strokeWidth="2" />
        )}
      </svg>
    </div>
  );
}
