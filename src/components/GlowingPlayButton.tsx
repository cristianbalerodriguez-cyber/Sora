import React from 'react';
import { Pause, Play } from 'lucide-react';
import { getPlayButtonSkin } from '../data/skins';

interface GlowingPlayButtonProps {
  skinId?: string;
  isPlaying?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
  className?: string;
  asBadge?: boolean;
}

const BUTTON_SIZE: Record<NonNullable<GlowingPlayButtonProps['size']>, { outer: string; icon: string }> = {
  sm: { outer: 'w-9 h-9', icon: 'w-4 h-4' },
  md: { outer: 'w-11 h-11', icon: 'w-5 h-5' },
  lg: { outer: 'w-14 h-14', icon: 'w-6 h-6' },
  xl: { outer: 'w-16 h-16', icon: 'w-7 h-7' },
};

export const GlowingPlayButton: React.FC<GlowingPlayButtonProps> = ({
  skinId,
  isPlaying = false,
  size = 'lg',
  onClick,
  ariaLabel,
  className = '',
  asBadge = false,
}) => {
  const skin = getPlayButtonSkin(skinId);
  const sz = BUTTON_SIZE[size];
  const hasGlowRing = Boolean(skin.ringClass);

  const circleClasses = `relative z-10 rounded-full flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform ${
    asBadge ? '' : 'cursor-pointer'
  } ${sz.outer} ${skin.animationClass || ''}`;

  const circleStyle = {
    background: skin.background,
    color: skin.iconColor,
    boxShadow: `0 6px 22px ${skin.glowColor}`,
    '--btn-glow': skin.glowColor,
  } as React.CSSProperties;

  const iconEl = isPlaying ? (
    <Pause className={`${sz.icon} fill-current`} />
  ) : (
    <Play className={`${sz.icon} fill-current ml-0.5`} />
  );

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {hasGlowRing && (
        <span
          aria-hidden="true"
          className={`absolute -inset-[3px] rounded-full opacity-90 blur-[2px] sonora-ring-spin pointer-events-none ${skin.ringClass}`}
        />
      )}
      {hasGlowRing && (
        <span
          aria-hidden="true"
          className={`absolute -inset-[6px] rounded-full opacity-40 blur-md pointer-events-none ${skin.ringClass}`}
        />
      )}
      {asBadge ? (
        <span aria-hidden="true" className={circleClasses} style={circleStyle}>
          {iconEl}
        </span>
      ) : (
        <button
          type="button"
          onClick={onClick}
          aria-label={ariaLabel || (isPlaying ? 'Pausar' : 'Reproducir')}
          className={circleClasses}
          style={circleStyle}
        >
          {iconEl}
        </button>
      )}
    </span>
  );
};
