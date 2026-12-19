export interface AvatarSkin {
  id: string;
  name: string;
  background: string;
  textColor: string;
  ringColor?: string;
  animationClass?: string;
  badge?: 'disc' | 'wave' | 'star' | 'crown' | 'flame' | 'bolt' | 'none';
}

export interface PlayButtonSkin {
  id: string;
  name: string;
  category: 'solid' | 'glow';
  /** Solid or gradient CSS background */
  background: string;
  /** Icon color inside the circular play button */
  iconColor: string;
  /** Glow shadow tint */
  glowColor: string;
  /** Accent hex used for active UI highlights matching this skin */
  accentHex: string;
  /** Optional CSS animation class defined in index.css */
  animationClass?: string;
  /** Optional animated outer ring class */
  ringClass?: string;
}

export const AVATAR_SKINS: AvatarSkin[] = [
  {
    id: 'ocean-blue',
    name: 'Azul Clásico',
    background: 'linear-gradient(145deg, #60A5FA 0%, #2563EB 100%)',
    textColor: '#0A0F1F',
    badge: 'none',
  },
  {
    id: 'emerald-pulse',
    name: 'Verde Neón',
    background: 'linear-gradient(135deg, #34D399 0%, #1DB954 60%, #065F46 100%)',
    textColor: '#04140B',
    ringColor: 'rgba(29, 185, 84, 0.75)',
    animationClass: 'sonora-avatar-glow',
    badge: 'none',
  },
  {
    id: 'sunset-gold',
    name: 'Atardecer',
    background: 'linear-gradient(135deg, #FDE047 0%, #FB923C 50%, #DB2777 100%)',
    textColor: '#1F0A0A',
    badge: 'none',
  },
  {
    id: 'cyber-rgb',
    name: 'Arcoíris RGB',
    background: 'conic-gradient(from 0deg, #22D3EE, #A855F7, #F43F5E, #FACC15, #22C55E, #22D3EE)',
    textColor: '#FFFFFF',
    animationClass: 'sonora-avatar-rgb',
    badge: 'none',
  },
  {
    id: 'aurora-glow',
    name: 'Aurora',
    background: 'linear-gradient(135deg, #2DD4BF 0%, #3B82F6 50%, #8B5CF6 100%)',
    textColor: '#FFFFFF',
    ringColor: 'rgba(56, 189, 248, 0.7)',
    animationClass: 'sonora-avatar-aurora',
    badge: 'none',
  },
  {
    id: 'crimson-fire',
    name: 'Fuego',
    background: 'linear-gradient(145deg, #FACC15 0%, #F97316 45%, #DC2626 100%)',
    textColor: '#1A0505',
    ringColor: 'rgba(249, 115, 22, 0.75)',
    animationClass: 'sonora-avatar-glow',
    badge: 'flame',
  },
  {
    id: 'galaxy-violet',
    name: 'Galaxia',
    background: 'radial-gradient(circle at 30% 25%, #C084FC 0%, #6D28D9 48%, #0F0A1F 100%)',
    textColor: '#FFFFFF',
    ringColor: 'rgba(168, 85, 247, 0.7)',
    animationClass: 'sonora-avatar-glow',
    badge: 'star',
  },
  {
    id: 'vinyl-dark',
    name: 'Vinilo Pro',
    background: 'radial-gradient(circle at center, #27272A 0%, #111113 55%, #000000 100%)',
    textColor: '#FFFFFF',
    ringColor: 'rgba(255, 255, 255, 0.35)',
    badge: 'disc',
  },
  {
    id: 'liquid-gold',
    name: 'Oro Puro',
    background: 'linear-gradient(135deg, #FEF08A 0%, #EAB308 45%, #A16207 100%)',
    textColor: '#1C1302',
    ringColor: 'rgba(234, 179, 8, 0.7)',
    animationClass: 'sonora-avatar-shimmer',
    badge: 'crown',
  },
  {
    id: 'electric-bolt',
    name: 'Eléctrico',
    background: 'linear-gradient(135deg, #06B6D4 0%, #2563EB 50%, #EC4899 100%)',
    textColor: '#FFFFFF',
    ringColor: 'rgba(34, 211, 238, 0.75)',
    animationClass: 'sonora-avatar-glow',
    badge: 'bolt',
  },
];

export const PLAY_BUTTON_SKINS: PlayButtonSkin[] = [
  // Classic solid colors
  {
    id: 'spotify-green',
    name: 'Verde Clásico',
    category: 'solid',
    background: '#1DB954',
    iconColor: '#000000',
    glowColor: 'rgba(29, 185, 84, 0.35)',
    accentHex: '#1DB954',
  },
  {
    id: 'pure-white',
    name: 'Blanco Puro',
    category: 'solid',
    background: '#FFFFFF',
    iconColor: '#000000',
    glowColor: 'rgba(255, 255, 255, 0.25)',
    accentHex: '#1DB954',
  },
  {
    id: 'electric-blue',
    name: 'Azul Eléctrico',
    category: 'solid',
    background: '#38BDF8',
    iconColor: '#031521',
    glowColor: 'rgba(56, 189, 248, 0.4)',
    accentHex: '#38BDF8',
  },
  {
    id: 'crimson-red',
    name: 'Rojo Carmesí',
    category: 'solid',
    background: '#F43F5E',
    iconColor: '#FFFFFF',
    glowColor: 'rgba(244, 63, 94, 0.4)',
    accentHex: '#F43F5E',
  },
  {
    id: 'solar-amber',
    name: 'Ámbar Solar',
    category: 'solid',
    background: '#F59E0B',
    iconColor: '#1A0F00',
    glowColor: 'rgba(245, 158, 11, 0.4)',
    accentHex: '#F59E0B',
  },
  {
    id: 'royal-violet',
    name: 'Morado Real',
    category: 'solid',
    background: '#A855F7',
    iconColor: '#FFFFFF',
    glowColor: 'rgba(168, 85, 247, 0.4)',
    accentHex: '#A855F7',
  },

  // Glowing & Animated Skins
  {
    id: 'glow-emerald',
    name: 'Neón Verde',
    category: 'glow',
    background: 'linear-gradient(135deg, #4ADE80 0%, #1DB954 55%, #10B981 100%)',
    iconColor: '#02150B',
    glowColor: '#22C55E',
    accentHex: '#22C55E',
    animationClass: 'sonora-play-pulse',
    ringClass: 'sonora-play-ring-emerald',
  },
  {
    id: 'glow-rainbow',
    name: 'Arcoíris RGB',
    category: 'glow',
    background: 'linear-gradient(135deg, #22D3EE 0%, #A855F7 33%, #F43F5E 66%, #FACC15 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#A855F7',
    accentHex: '#C084FC',
    animationClass: 'sonora-play-flow',
    ringClass: 'sonora-play-ring-rgb',
  },
  {
    id: 'glow-aurora',
    name: 'Aurora Boreal',
    category: 'glow',
    background: 'linear-gradient(125deg, #2DD4BF 0%, #38BDF8 45%, #8B5CF6 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#38BDF8',
    accentHex: '#2DD4BF',
    animationClass: 'sonora-play-flow',
    ringClass: 'sonora-play-ring-aurora',
  },
  {
    id: 'glow-fire',
    name: 'Fuego Solar',
    category: 'glow',
    background: 'linear-gradient(135deg, #FDE047 0%, #F97316 50%, #DC2626 100%)',
    iconColor: '#1C0500',
    glowColor: '#F97316',
    accentHex: '#FB923C',
    animationClass: 'sonora-play-fire',
    ringClass: 'sonora-play-ring-fire',
  },
  {
    id: 'glow-cyber',
    name: 'Pulso Ciber',
    category: 'glow',
    background: 'linear-gradient(135deg, #22D3EE 0%, #3B82F6 50%, #EC4899 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#EC4899',
    accentHex: '#22D3EE',
    animationClass: 'sonora-play-pulse',
    ringClass: 'sonora-play-ring-cyber',
  },
  {
    id: 'glow-gold',
    name: 'Oro Líquido',
    category: 'glow',
    background: 'linear-gradient(135deg, #FEF08A 0%, #EAB308 45%, #CA8A04 100%)',
    iconColor: '#1C1302',
    glowColor: '#FACC15',
    accentHex: '#FACC15',
    animationClass: 'sonora-play-shimmer',
    ringClass: 'sonora-play-ring-gold',
  },
  {
    id: 'glow-galaxy',
    name: 'Onda Galaxia',
    category: 'glow',
    background: 'linear-gradient(135deg, #818CF8 0%, #9333EA 50%, #EC4899 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#9333EA',
    accentHex: '#A855F7',
    animationClass: 'sonora-play-pulse',
    ringClass: 'sonora-play-ring-galaxy',
  },
];

export function getAvatarSkin(id?: string): AvatarSkin {
  return AVATAR_SKINS.find((s) => s.id === id) || AVATAR_SKINS[0];
}

export function getPlayButtonSkin(id?: string): PlayButtonSkin {
  return PLAY_BUTTON_SKINS.find((s) => s.id === id) || PLAY_BUTTON_SKINS[0];
}
