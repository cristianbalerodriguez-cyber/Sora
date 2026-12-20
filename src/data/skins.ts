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
  category: 'solid' | 'glow' | 'special';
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
  /** Optional extra animated effect layer for special skins */
  specialEffect?: 'shockwave' | 'sonar' | 'orbit' | 'prism' | 'glitch' | 'phoenix';
}

export type VisualizerBarMode =
  | 'bars'
  | 'wave'
  | 'mirror'
  | 'dots'
  | 'line'
  | 'rainbow-flow'
  | 'shock-peaks'
  | 'aurora-silk'
  | 'cyber-pulse';

export interface VisualizerBarSkin {
  id: string;
  name: string;
  category: 'classic' | 'special';
  mode: VisualizerBarMode;
  colors: string[];
  cssGradient: string;
  glowColor?: string;
  description: string;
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
  {
    id: 'bubblegum-pink',
    name: 'Rosa Chicle',
    category: 'solid',
    background: '#F472B6',
    iconColor: '#1F0514',
    glowColor: 'rgba(244, 114, 182, 0.42)',
    accentHex: '#F472B6',
  },
  {
    id: 'glacial-cyan',
    name: 'Cian Glacial',
    category: 'solid',
    background: '#06B6D4',
    iconColor: '#03171B',
    glowColor: 'rgba(6, 182, 212, 0.42)',
    accentHex: '#06B6D4',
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
  {
    id: 'glow-ice-plasma',
    name: 'Plasma Hielo',
    category: 'glow',
    background: 'linear-gradient(135deg, #A5F3FC 0%, #06B6D4 50%, #2563EB 100%)',
    iconColor: '#021520',
    glowColor: '#22D3EE',
    accentHex: '#22D3EE',
    animationClass: 'sonora-play-flow',
    ringClass: 'sonora-play-ring-ice',
  },
  {
    id: 'glow-neon-lavender',
    name: 'Lavanda Neón',
    category: 'glow',
    background: 'linear-gradient(135deg, #F0ABFC 0%, #C084FC 48%, #7C3AED 100%)',
    iconColor: '#190524',
    glowColor: '#E879F9',
    accentHex: '#E879F9',
    animationClass: 'sonora-play-shimmer',
    ringClass: 'sonora-play-ring-lavender',
  },
  {
    id: 'glow-cosmic-mint',
    name: 'Esmeralda Cósmica',
    category: 'glow',
    background: 'linear-gradient(135deg, #6EE7B7 0%, #10B981 48%, #0EA5E9 100%)',
    iconColor: '#021A14',
    glowColor: '#34D399',
    accentHex: '#34D399',
    animationClass: 'sonora-play-flow',
    ringClass: 'sonora-play-ring-mint',
  },
  {
    id: 'glow-electric-ruby',
    name: 'Rubí Eléctrico',
    category: 'glow',
    background: 'linear-gradient(135deg, #FB7185 0%, #E11D48 52%, #9333EA 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#F43F5E',
    accentHex: '#FB7185',
    animationClass: 'sonora-play-pulse',
    ringClass: 'sonora-play-ring-ruby',
  },
  {
    id: 'glow-vapor-sunset',
    name: 'Atardecer Vapor',
    category: 'glow',
    background: 'linear-gradient(135deg, #FDBA74 0%, #F472B6 50%, #6366F1 100%)',
    iconColor: '#1C0814',
    glowColor: '#F472B6',
    accentHex: '#F472B6',
    animationClass: 'sonora-play-flow',
    ringClass: 'sonora-play-ring-vapor',
  },

  // Special Animated Skins (custom animated effects & rings)
  {
    id: 'special-supernova',
    name: 'Supernova',
    category: 'special',
    background: 'radial-gradient(circle at 30% 30%, #FFFFFF 0%, #FDE047 28%, #F97316 62%, #DC2626 100%)',
    iconColor: '#1A0400',
    glowColor: '#F97316',
    accentHex: '#FACC15',
    animationClass: 'sonora-play-supernova',
    ringClass: 'sonora-play-ring-fire',
    specialEffect: 'shockwave',
  },
  {
    id: 'special-prism',
    name: 'Prisma Holo',
    category: 'special',
    background: 'linear-gradient(135deg, #67E8F9 0%, #C084FC 28%, #F9A8D4 56%, #FDE68A 82%, #6EE7B7 100%)',
    iconColor: '#0F172A',
    glowColor: '#C084FC',
    accentHex: '#67E8F9',
    animationClass: 'sonora-play-prism',
    ringClass: 'sonora-play-ring-prism',
    specialEffect: 'prism',
  },
  {
    id: 'special-heartbeat',
    name: 'Latido Bajo',
    category: 'special',
    background: 'radial-gradient(circle at 35% 30%, #6EE7B7 0%, #1DB954 55%, #047857 100%)',
    iconColor: '#03170D',
    glowColor: '#22C55E',
    accentHex: '#22C55E',
    animationClass: 'sonora-play-heartbeat',
    ringClass: 'sonora-play-ring-emerald',
    specialEffect: 'sonar',
  },
  {
    id: 'special-orbit',
    name: 'Órbita Galáctica',
    category: 'special',
    background: 'radial-gradient(circle at 35% 30%, #818CF8 0%, #6D28D9 52%, #1E1B4B 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#818CF8',
    accentHex: '#A78BFA',
    animationClass: 'sonora-play-pulse',
    ringClass: 'sonora-play-ring-galaxy',
    specialEffect: 'orbit',
  },
  {
    id: 'special-phoenix',
    name: 'Llama Espectral',
    category: 'special',
    background: 'linear-gradient(180deg, #FEF08A 0%, #FB923C 42%, #EF4444 78%, #7F1D1D 100%)',
    iconColor: '#1F0500',
    glowColor: '#EF4444',
    accentHex: '#FB923C',
    animationClass: 'sonora-play-phoenix',
    ringClass: 'sonora-play-ring-phoenix',
    specialEffect: 'phoenix',
  },
  {
    id: 'special-cyberglitch',
    name: 'Glitch Neón',
    category: 'special',
    background: 'linear-gradient(135deg, #06B6D4 0%, #111827 50%, #EC4899 100%)',
    iconColor: '#FFFFFF',
    glowColor: '#22D3EE',
    accentHex: '#22D3EE',
    animationClass: 'sonora-play-glitch',
    ringClass: 'sonora-play-ring-glitch',
    specialEffect: 'glitch',
  },
];

export const VISUALIZER_BAR_SKINS: VisualizerBarSkin[] = [
  {
    id: 'accent-bars',
    name: 'Clásico Sonora',
    category: 'classic',
    mode: 'bars',
    colors: ['#1DB954', '#4ADE80'],
    cssGradient: 'var(--sonora-accent)',
    glowColor: 'var(--sonora-accent)',
    description: 'Barras limpias con tu color activo',
  },
  {
    id: 'neon-gradient',
    name: 'Degradado Neón',
    category: 'classic',
    mode: 'bars',
    colors: ['#22D3EE', '#A855F7', '#EC4899'],
    cssGradient: 'linear-gradient(90deg, #22D3EE, #A855F7, #EC4899)',
    glowColor: '#A855F7',
    description: 'Cian, violeta y rosa vibrante',
  },
  {
    id: 'fire-meter',
    name: 'Fuego Vivo',
    category: 'classic',
    mode: 'bars',
    colors: ['#FDE047', '#F97316', '#EF4444'],
    cssGradient: 'linear-gradient(90deg, #FDE047, #F97316, #EF4444)',
    glowColor: '#F97316',
    description: 'Barras térmicas estilo VU meter',
  },
  {
    id: 'emerald-studio',
    name: 'Estudio Pro',
    category: 'classic',
    mode: 'bars',
    colors: ['#10B981', '#84CC16', '#FACC15'],
    cssGradient: 'linear-gradient(90deg, #10B981, #84CC16, #FACC15)',
    glowColor: '#10B981',
    description: 'Analizador LED de consola',
  },
  {
    id: 'ocean-wave',
    name: 'Onda Oceánica',
    category: 'classic',
    mode: 'wave',
    colors: ['#67E8F9', '#3B82F6', '#6366F1'],
    cssGradient: 'linear-gradient(90deg, #67E8F9, #3B82F6, #6366F1)',
    glowColor: '#38BDF8',
    description: 'Onda fluida que respira con el tono',
  },
  {
    id: 'mirror-pulse',
    name: 'Espejo Simétrico',
    category: 'classic',
    mode: 'mirror',
    colors: ['#C084FC', '#F472B6', '#FB7185'],
    cssGradient: 'linear-gradient(90deg, #C084FC, #F472B6, #FB7185)',
    glowColor: '#F472B6',
    description: 'Barras espejadas desde el centro',
  },
  {
    id: 'dots-matrix',
    name: 'Matriz LED',
    category: 'classic',
    mode: 'dots',
    colors: ['#34D399', '#22D3EE', '#818CF8'],
    cssGradient: 'linear-gradient(90deg, #34D399, #22D3EE, #818CF8)',
    glowColor: '#22D3EE',
    description: 'Bloques LED segmentados en vivo',
  },
  {
    id: 'minimal-line',
    name: 'Línea Oscilo',
    category: 'classic',
    mode: 'line',
    colors: ['#FFFFFF', '#38BDF8'],
    cssGradient: 'linear-gradient(90deg, #38BDF8, #FFFFFF, #38BDF8)',
    glowColor: '#38BDF8',
    description: 'Trazo fino estilo osciloscopio',
  },
  // Special Animated Music-Reactive Bar Skins
  {
    id: 'special-rainbow-flow',
    name: 'Arcoíris Vivo',
    category: 'special',
    mode: 'rainbow-flow',
    colors: ['#22D3EE', '#A855F7', '#F43F5E', '#FACC15', '#22C55E'],
    cssGradient: 'linear-gradient(90deg, #22D3EE, #A855F7, #F43F5E, #FACC15, #22C55E)',
    glowColor: '#C084FC',
    description: 'Colores RGB en movimiento continuo',
  },
  {
    id: 'special-shock-peaks',
    name: 'Picos Energía',
    category: 'special',
    mode: 'shock-peaks',
    colors: ['#FDE047', '#F97316', '#EC4899'],
    cssGradient: 'linear-gradient(90deg, #FDE047, #F97316, #EC4899)',
    glowColor: '#FACC15',
    description: 'Barras con topes láser flotantes',
  },
  {
    id: 'special-aurora-silk',
    name: 'Aurora Seda',
    category: 'special',
    mode: 'aurora-silk',
    colors: ['#2DD4BF', '#38BDF8', '#A78BFA', '#F472B6'],
    cssGradient: 'linear-gradient(90deg, #2DD4BF, #38BDF8, #A78BFA, #F472B6)',
    glowColor: '#2DD4BF',
    description: 'Doble onda luminosa translúcida',
  },
  {
    id: 'special-cyber-pulse',
    name: 'Pulso Ciber',
    category: 'special',
    mode: 'cyber-pulse',
    colors: ['#22D3EE', '#3B82F6', '#EC4899'],
    cssGradient: 'linear-gradient(90deg, #22D3EE, #3B82F6, #EC4899)',
    glowColor: '#22D3EE',
    description: 'Barras espejadas con destello neón',
  },
];

export function getAvatarSkin(id?: string): AvatarSkin {
  return AVATAR_SKINS.find((s) => s.id === id) || AVATAR_SKINS[0];
}

export function getPlayButtonSkin(id?: string): PlayButtonSkin {
  return PLAY_BUTTON_SKINS.find((s) => s.id === id) || PLAY_BUTTON_SKINS[0];
}

export function getVisualizerBarSkin(id?: string): VisualizerBarSkin {
  return VISUALIZER_BAR_SKINS.find((s) => s.id === id) || VISUALIZER_BAR_SKINS[0];
}
