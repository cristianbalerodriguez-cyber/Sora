import React from 'react';
import { Crown, Disc3, Flame, Sparkles, Zap } from 'lucide-react';
import { AppSettings } from '../types/media';
import { getAvatarSkin } from '../data/skins';

interface CustomAvatarProps {
  settings: AppSettings;
  customAvatarImageUrl: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onClick?: () => void;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<CustomAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-sm',
  md: 'w-10 h-10 text-base',
  lg: 'w-14 h-14 text-xl',
  xl: 'w-20 h-20 text-3xl',
};

export const CustomAvatar: React.FC<CustomAvatarProps> = ({
  settings,
  customAvatarImageUrl,
  size = 'md',
  onClick,
  title = 'Personalizar icono de perfil',
}) => {
  const skin = getAvatarSkin(settings.avatarSkinId);
  const usePhoto = settings.avatarType === 'image' && Boolean(customAvatarImageUrl);
  const displayLetter = (settings.avatarLetter ?? '').trim().slice(0, 1).toUpperCase();
  const isSpinningRgb = !usePhoto && skin.id === 'cyber-rgb';

  const renderInnerContent = () => {
    if (usePhoto && customAvatarImageUrl) {
      return (
        <img
          src={customAvatarImageUrl}
          alt="Avatar personalizado"
          className="w-full h-full object-cover"
        />
      );
    }

    if (displayLetter) {
      return (
        <span
          className="relative z-10 font-display font-extrabold leading-none select-none drop-shadow-sm"
          style={{ color: skin.textColor }}
        >
          {displayLetter}
        </span>
      );
    }

    const iconClass = size === 'xl' ? 'w-8 h-8' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';
    switch (skin.badge) {
      case 'disc':
        return <Disc3 className={`relative z-10 ${iconClass}`} style={{ color: skin.textColor }} />;
      case 'flame':
        return <Flame className={`relative z-10 ${iconClass}`} style={{ color: skin.textColor }} />;
      case 'star':
        return <Sparkles className={`relative z-10 ${iconClass}`} style={{ color: skin.textColor }} />;
      case 'crown':
        return <Crown className={`relative z-10 ${iconClass}`} style={{ color: skin.textColor }} />;
      case 'bolt':
        return <Zap className={`relative z-10 ${iconClass}`} style={{ color: skin.textColor }} />;
      default:
        return (
          <span
            className="relative z-10 font-display font-extrabold leading-none select-none"
            style={{ color: skin.textColor }}
          >
            S
          </span>
        );
    }
  };

  const inner = (
    <span
      className={`relative rounded-full overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-white/15 shadow-lg transition-transform ${SIZE_CLASSES[size]} ${
        !usePhoto && skin.animationClass && !isSpinningRgb ? skin.animationClass : ''
      } ${onClick ? 'active:scale-95 hover:scale-105 cursor-pointer' : ''}`}
      style={
        {
          '--avatar-ring': skin.ringColor || 'rgba(56, 189, 248, 0.5)',
          background: usePhoto ? '#181818' : skin.background,
        } as React.CSSProperties
      }
    >
      {isSpinningRgb && (
        <span
          aria-hidden="true"
          className="absolute inset-0 sonora-avatar-rgb"
          style={{ background: skin.background }}
        />
      )}
      {isSpinningRgb && (
        <span aria-hidden="true" className="absolute inset-[2.5px] rounded-full bg-[#121212]/70" />
      )}
      {!usePhoto && skin.badge === 'disc' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border border-white/15 opacity-50"
          style={{
            background:
              'repeating-radial-gradient(circle at center, transparent 0, transparent 4px, rgba(255,255,255,0.08) 5px)',
          }}
        />
      )}
      {renderInnerContent()}
    </span>
  );

  if (!onClick) return inner;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={title}
      title={title}
      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonora-accent)] shrink-0"
    >
      {inner}
    </button>
  );
};
