import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Palette,
  Smartphone,
  Code2,
  Copy,
  Check,
  ShieldCheck,
  Volume1,
  Download,
  Package,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { ACCENT_COLORS, FLUTTER_ARCHITECTURE_DOCS } from '../data/catalog';
import { AVATAR_SKINS, PLAY_BUTTON_SKINS, VISUALIZER_BAR_SKINS } from '../data/skins';
import { AppSettings } from '../types/media';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PermissionState, isNativeAndroid, requestBatteryOptimizationExemption } from '../services/nativeAndroid';
import { CustomAvatar } from './CustomAvatar';
import { GlowingPlayButton } from './GlowingPlayButton';
import { MusicReactiveBar } from './MusicReactiveBar';
import { HOME_BG_PRESETS } from './HomeView';

interface SettingsAndArchModalProps {
  open: boolean;
  initialSection?: 'settings' | 'apk' | 'architecture';
  focusBlock?: 'avatar' | 'playbtn' | null;
  settings: AppSettings;
  customAvatarImageUrl: string | null;
  customBgImageUrl?: string | null;
  mediaPermission: PermissionState;
  onRequestMediaPermissions: () => void;
  onChangeSettings: (next: AppSettings) => void;
  onUploadAvatarImage: (file: File) => void | Promise<unknown>;
  onResetAvatarImage: () => void;
  onUploadBgImage?: (file: File) => void | Promise<unknown>;
  onResetBgImage?: () => void;
  onTestAudioDucking: () => void;
  onClose: () => void;
}

type ArchTab = 'tree' | 'db' | 'manifest' | 'handler';

export const SettingsAndArchModal: React.FC<SettingsAndArchModalProps> = ({
  open,
  initialSection = 'settings',
  settings,
  customAvatarImageUrl,
  customBgImageUrl = null,
  mediaPermission,
  onRequestMediaPermissions,
  onChangeSettings,
  onUploadAvatarImage,
  onResetAvatarImage,
  onUploadBgImage,
  onResetBgImage,
  onTestAudioDucking,
  onClose,
}) => {
  const [section, setSection] = useState<'settings' | 'apk' | 'architecture'>(initialSection);
  const [archTab, setArchTab] = useState<ArchTab>('tree');
  const [copied, setCopied] = useState(false);
  const [copiedApkCmd, setCopiedApkCmd] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    if (open) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  if (!open) return null;

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://sonora.app';
  const capacitorCmd = `npm install --legacy-peer-deps && npm run build\nnpm install --legacy-peer-deps @capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7\nnpx cap add android && npx cap sync android\ncd android && ./gradlew assembleDebug`;

  const activeCode =
    archTab === 'tree'
      ? FLUTTER_ARCHITECTURE_DOCS.folderTree
      : archTab === 'db'
        ? FLUTTER_ARCHITECTURE_DOCS.databaseSchema
        : archTab === 'manifest'
          ? FLUTTER_ARCHITECTURE_DOCS.manifestPermissions
          : FLUTTER_ARCHITECTURE_DOCS.audioHandlerCode;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const handleCopyApkCmd = () => {
    navigator.clipboard.writeText(capacitorCmd).then(() => {
      setCopiedApkCmd(true);
      setTimeout(() => setCopiedApkCmd(false), 1800);
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-3xl max-h-[90vh] flex flex-col bg-[#181818] border-t md:border border-white/10 rounded-t-3xl md:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-1.5 p-1 bg-[#121212] rounded-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSection('settings')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                section === 'settings' ? 'bg-[#282828] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>Ajustes</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('apk')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                section === 'apk' ? 'bg-[#282828] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-4 h-4 text-[var(--sonora-accent)]" />
              <span>Instalar / APK Android</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('architecture')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                section === 'architecture' ? 'bg-[#282828] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Code2 className="w-4 h-4" />
              <span>Arquitectura Flutter</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {section === 'settings' && (
            <>
              {/* Top-left Avatar Circle Customization (Phone image or Pre-made Skins) */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <CustomAvatar
                      settings={settings}
                      customAvatarImageUrl={customAvatarImageUrl}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <UserCircle2 className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                        <span className="truncate">
                          {settings.profileName?.trim()
                            ? settings.profileName.trim()
                            : 'Icono circular superior izquierdo'}
                        </span>
                      </h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Cambia tu nombre, pon una foto de tu galería o elige una skin lista.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Name Input */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#1C1C1C] border border-white/10 focus-within:border-[var(--sonora-accent)] text-xs font-semibold text-zinc-300 flex items-center gap-2.5 transition-colors">
                    <span className="shrink-0">Tu nombre</span>
                    <input
                      type="text"
                      maxLength={28}
                      value={settings.profileName || ''}
                      placeholder="Ej. Ricardo, Ana..."
                      onChange={(e) => {
                        const nextName = e.target.value;
                        const firstLetter = nextName.trim().slice(0, 1).toUpperCase();
                        onChangeSettings({
                          ...settings,
                          profileName: nextName,
                          avatarLetter: firstLetter || settings.avatarLetter,
                        });
                      }}
                      className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-white placeholder:text-zinc-500 outline-none"
                    />
                  </label>

                  <label className="min-h-[42px] px-3 rounded-xl bg-[#1C1C1C] border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center justify-between gap-2 shrink-0">
                    <span>Letra</span>
                    <input
                      type="text"
                      maxLength={1}
                      value={settings.avatarLetter}
                      placeholder="R"
                      onChange={(e) =>
                        onChangeSettings({
                          ...settings,
                          avatarType: 'skin',
                          avatarLetter: e.target.value.toUpperCase().slice(0, 1),
                        })
                      }
                      className="w-8 h-7 rounded bg-[#2A2A2A] text-center font-bold text-white outline-none focus:ring-1 focus:ring-[var(--sonora-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingAvatar(true);
                      try {
                        await onUploadAvatarImage(file);
                      } finally {
                        setUploadingAvatar(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-70 text-xs font-bold text-black inline-flex items-center gap-2 cursor-pointer transition-all"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImageIcon className="w-4 h-4" />
                    )}
                    <span>{uploadingAvatar ? 'Cargando foto...' : 'Subir imagen de la galería'}</span>
                  </button>

                  {settings.avatarType === 'image' && customAvatarImageUrl && (
                    <button
                      type="button"
                      onClick={onResetAvatarImage}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Quitar foto</span>
                    </button>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold text-zinc-300 mb-2">Skins listas para el icono</p>
                  <div className="grid grid-cols-5 sm:grid-cols-5 gap-2">
                    {AVATAR_SKINS.map((sk) => {
                      const active = settings.avatarType === 'skin' && settings.avatarSkinId === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() =>
                            onChangeSettings({
                              ...settings,
                              avatarType: 'skin',
                              avatarSkinId: sk.id,
                            })
                          }
                          className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                            active
                              ? 'border-[var(--sonora-accent)] bg-white/10'
                              : 'border-white/10 bg-[#181818] hover:border-white/25'
                          }`}
                        >
                          <CustomAvatar
                            settings={{ ...settings, avatarType: 'skin', avatarSkinId: sk.id }}
                            customAvatarImageUrl={null}
                            size="sm"
                          />
                          <span className="text-[10px] font-semibold text-zinc-200 truncate w-full text-center">
                            {sk.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Wallpaper / Background Image Customization */}
              {onUploadBgImage && onResetBgImage && (
                <div className="p-4 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                        <span>Imagen de fondo de pantalla</span>
                      </h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Sube una foto optimizada desde tu galería, elige un color o usa un fondo degradado.
                      </p>
                    </div>
                    {settings.homeBgType === 'image' && customBgImageUrl && (
                      <img
                        src={customBgImageUrl}
                        alt="Vista previa de fondo"
                        className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {HOME_BG_PRESETS.map((preset) => {
                      const active = settings.homeBgType === 'preset' && settings.homeBgPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onChangeSettings({
                              ...settings,
                              homeBgType: 'preset',
                              homeBgPreset: preset.id,
                            })
                          }
                          className={`flex flex-col items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                            active
                              ? 'border-[var(--sonora-accent)] bg-white/10'
                              : 'border-white/10 bg-[#181818] hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-full h-7 rounded-md border border-white/10"
                            style={{ background: preset.css }}
                          />
                          <span className="text-[10px] font-medium text-zinc-200 truncate w-full text-center">
                            {preset.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingBg(true);
                        try {
                          await onUploadBgImage(file);
                        } finally {
                          setUploadingBg(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingBg}
                      onClick={() => bgInputRef.current?.click()}
                      className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-70 text-xs font-bold text-black inline-flex items-center gap-2 cursor-pointer transition-all"
                    >
                      {uploadingBg ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImageIcon className="w-4 h-4" />
                      )}
                      <span>{uploadingBg ? 'Optimizando fondo...' : 'Subir foto de fondo'}</span>
                    </button>

                    <label className="min-h-[42px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="color"
                        value={settings.homeBgColor || '#121212'}
                        onChange={(e) =>
                          onChangeSettings({
                            ...settings,
                            homeBgType: 'color',
                            homeBgColor: e.target.value,
                          })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                      <span>Color</span>
                    </label>

                    <button
                      type="button"
                      onClick={onResetBgImage}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restablecer</span>
                    </button>
                  </div>

                  {settings.homeBgType === 'image' && customBgImageUrl && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <label className="space-y-1.5">
                        <div className="flex justify-between text-xs text-zinc-300">
                          <span>Oscuridad</span>
                          <span className="font-mono tabular-nums">{settings.homeBgDim}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={85}
                          value={settings.homeBgDim}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, homeBgDim: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--sonora-accent)]"
                        />
                      </label>

                      <label className="space-y-1.5">
                        <div className="flex justify-between text-xs text-zinc-300">
                          <span>Desenfoque</span>
                          <span className="font-mono tabular-nums">{settings.homeBgBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          value={settings.homeBgBlur}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, homeBgBlur: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--sonora-accent)]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Glowing & Animated Play Button Skin Picker */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                      <span>Botón de reproducción (brillo y animación)</span>
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Cambia el color del botón verde por colores sólidos o estilos neón que brillan y se mueven.
                    </p>
                  </div>
                  <div className="shrink-0 pl-2">
                    <GlowingPlayButton skinId={settings.playButtonSkinId} size="lg" />
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-300 mb-2 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Especiales con animación</span>
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {PLAY_BUTTON_SKINS.filter((s) => s.category === 'special').map((sk) => {
                        const active = settings.playButtonSkinId === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() =>
                              onChangeSettings({
                                ...settings,
                                playButtonSkinId: sk.id,
                                accentColor: sk.accentHex,
                              })
                            }
                            className={`flex flex-col items-center gap-2.5 p-3.5 rounded-xl border transition-all overflow-hidden ${
                              active
                                ? 'border-amber-300 bg-amber-300/10'
                                : 'border-white/10 bg-[#181818] hover:border-amber-300/45'
                            }`}
                          >
                            <div className="py-1">
                              <GlowingPlayButton skinId={sk.id} size="sm" asBadge />
                            </div>
                            <span className="text-[11px] font-bold text-white truncate w-full text-center">
                              {sk.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-zinc-300 mb-2">Colores que brillan y con animación</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {PLAY_BUTTON_SKINS.filter((s) => s.category === 'glow').map((sk) => {
                        const active = settings.playButtonSkinId === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() =>
                              onChangeSettings({
                                ...settings,
                                playButtonSkinId: sk.id,
                                accentColor: sk.accentHex,
                              })
                            }
                            className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                              active
                                ? 'border-white bg-white/10'
                                : 'border-white/10 bg-[#181818] hover:border-white/25'
                            }`}
                          >
                            <GlowingPlayButton skinId={sk.id} size="sm" asBadge />
                            <span className="text-[11px] font-bold text-white truncate w-full text-center">
                              {sk.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-zinc-300 mb-2">Colores sólidos</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {PLAY_BUTTON_SKINS.filter((s) => s.category === 'solid').map((sk) => {
                        const active = settings.playButtonSkinId === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() =>
                              onChangeSettings({
                                ...settings,
                                playButtonSkinId: sk.id,
                                accentColor: sk.accentHex,
                              })
                            }
                            className={`min-h-[42px] px-3 rounded-xl border flex items-center gap-2 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-white bg-white/10 text-white'
                                : 'border-white/10 bg-[#181818] text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            <span
                              className="w-5 h-5 rounded-full shrink-0 border border-white/20"
                              style={{ background: sk.background }}
                            />
                            <span>{sk.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Music-Reactive Tone Bar Skin Picker */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                    <span>Barra que sigue el tono de la música</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Elige el estilo y las animaciones de la barra en vivo del reproductor y del ecualizador.
                  </p>
                </div>

                <div className="rounded-xl bg-[#0B0B0D] border border-white/10 p-3">
                  <MusicReactiveBar
                    skinId={settings.visualizerBarSkinId}
                    enabled={true}
                    forceAnimate={true}
                    height={48}
                    compact
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-300 mb-2 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Especiales con animación</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {VISUALIZER_BAR_SKINS.filter((s) => s.category === 'special').map((sk) => {
                        const active = (settings.visualizerBarSkinId || 'accent-bars') === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() =>
                              onChangeSettings({
                                ...settings,
                                visualizerBarSkinId: sk.id,
                              })
                            }
                            className={`text-left p-3 rounded-xl border transition-all space-y-2 ${
                              active
                                ? 'border-amber-300 bg-amber-300/10'
                                : 'border-white/10 bg-[#181818] hover:border-amber-300/45'
                            }`}
                          >
                            <div className="rounded-lg bg-black/50 px-2 py-1.5">
                              <MusicReactiveBar
                                skinId={sk.id}
                                enabled={true}
                                forceAnimate={true}
                                height={26}
                                compact
                              />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-white">{sk.name}</p>
                              <p className="text-[11px] text-zinc-400">{sk.description}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-zinc-300 mb-2">Estilos clásicos y degradados</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {VISUALIZER_BAR_SKINS.filter((s) => s.category === 'classic').map((sk) => {
                        const active = (settings.visualizerBarSkinId || 'accent-bars') === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() =>
                              onChangeSettings({
                                ...settings,
                                visualizerBarSkinId: sk.id,
                              })
                            }
                            className={`flex flex-col items-start gap-1.5 p-2.5 rounded-xl border transition-all ${
                              active
                                ? 'border-white bg-white/10'
                                : 'border-white/10 bg-[#181818] hover:border-white/25'
                            }`}
                          >
                            <span
                              className="w-full h-2.5 rounded-full"
                              style={{ background: sk.cssGradient }}
                            />
                            <span className="text-[11px] font-bold text-white truncate w-full text-left">
                              {sk.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white mb-1">Color de acento de la interfaz</h3>
                <p className="text-xs text-zinc-400 mb-3">Personaliza el color de controles activos, barras y botones.</p>
                <div className="flex flex-wrap items-center gap-3">
                  {ACCENT_COLORS.map((c) => {
                    const active = settings.accentColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => onChangeSettings({ ...settings, accentColor: c.hex })}
                        className={`min-h-[44px] px-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-medium transition-colors ${
                          active ? 'border-white bg-white/10 text-white' : 'border-white/10 bg-[#121212] text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: c.hex }} />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white">Permisos, segundo plano y Audio Focus</h3>

                <div className="p-4 rounded-xl bg-[#121212] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                      Permisos completos (Audio, Video, Imágenes y Notificaciones)
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Necesario para descargas en Descargas/Sonora, cambiar tu foto/fondo desde la galería y controlar la música fuera de la app.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestMediaPermissions}
                    className={`min-h-[40px] px-4 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                      mediaPermission === 'granted'
                        ? 'bg-[var(--sonora-accent)]/15 text-[var(--sonora-accent)] border border-[var(--sonora-accent)]/40'
                        : 'bg-[var(--sonora-accent)] text-black hover:brightness-110'
                    }`}
                  >
                    {mediaPermission === 'granted' ? 'Permisos activos' : 'Activar permisos'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[#121212] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                      Seguir sonando fuera de la app y con pantalla apagada
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Quita la restricción de batería en Android para que la música no se detenga al salir de Sonora o bloquear el teléfono.
                    </p>
                  </div>
                  {isNativeAndroid() ? (
                    <button
                      type="button"
                      onClick={() => requestBatteryOptimizationExemption()}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black whitespace-nowrap shrink-0"
                    >
                      Sin ahorro de batería
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-[var(--sonora-accent)] shrink-0">Habilitado</span>
                  )}
                </div>

                <label className="p-4 rounded-xl bg-[#121212] border border-white/5 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">Atenuar volumen en interrupciones (Audio Focus)</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Reduce temporalmente el nivel de audio durante notificaciones o llamadas.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.audioFocusDucking}
                    onChange={(e) => onChangeSettings({ ...settings, audioFocusDucking: e.target.checked })}
                    className="w-5 h-5 accent-[var(--sonora-accent)] cursor-pointer shrink-0"
                  />
                </label>

                <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#121212] border border-white/5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">Simular atenuación de Audio Focus</p>
                    <p className="text-xs text-zinc-400 mt-0.5">Prueba cómo baja la ganancia DSP durante 2.5 segundos.</p>
                  </div>
                  <button
                    type="button"
                    onClick={onTestAudioDucking}
                    className="min-h-[40px] px-4 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <Volume1 className="w-4 h-4" />
                    <span>Probar Ducking</span>
                  </button>
                </div>

                <label className="p-4 rounded-xl bg-[#121212] border border-white/5 flex items-center justify-between gap-4 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-zinc-400" />
                      Mantener pantalla encendida en modo Video (Wake Lock)
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">Evita que el dispositivo suspenda la pantalla al ver videoclips.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.keepScreenAwakeVideo}
                    onChange={(e) => onChangeSettings({ ...settings, keepScreenAwakeVideo: e.target.checked })}
                    className="w-5 h-5 accent-[var(--sonora-accent)] cursor-pointer shrink-0"
                  />
                </label>
              </div>
            </>
          )}

          {section === 'apk' && (
            <div className="space-y-5">
              {/* Direct 1-Tap Android WebAPK Install (No publishing / no payment method required) */}
              <div className="p-5 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                <div className="flex items-start gap-3.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="Sonora App Icon"
                    className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-white/10"
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white">
                      1. Instalar en tu Android SIN publicar y SIN tarjeta
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                      No necesitas publicar en Cloud Run ni agregar método de pago. Si abres esta URL directamente en <strong>Google Chrome de tu teléfono Android</strong> (usando tu misma cuenta de Google), Chrome te permite instalar Sonora como app nativa en pantalla completa.
                    </p>
                  </div>
                </div>

                {isInstalled ? (
                  <div className="p-3.5 rounded-xl bg-[var(--sonora-accent)]/15 border border-[var(--sonora-accent)]/40 text-xs font-semibold text-[var(--sonora-accent)]">
                    Sonora ya está instalada y ejecutándose en modo aplicación independiente.
                  </div>
                ) : isInstallable ? (
                  <button
                    type="button"
                    onClick={() => install()}
                    className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-sm font-bold text-black flex items-center justify-center gap-2 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>Instalar App en este dispositivo ahora</span>
                  </button>
                ) : isIOS ? (
                  <div className="p-3.5 rounded-xl bg-[#181818] border border-white/10 text-xs text-zinc-300 leading-relaxed">
                    En iPhone o iPad: abre Sonora en <strong>Safari</strong>, toca el icono <strong>Compartir</strong> y elige <strong>Agregar a inicio</strong>.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-[#181818] border border-white/10 text-xs text-zinc-300 leading-relaxed">
                      1. Pulsa el botón verde abajo desde tu celular Android para abrir Sonora fuera del marco en Google Chrome.<br />
                      2. Toca el menú <strong>⋮</strong> (arriba a la derecha) y pulsa <strong>“Instalar aplicación”</strong> o <strong>“Agregar a la pantalla principal”</strong>.
                    </div>
                    <a
                      href={originUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center justify-center gap-2 transition-all"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Abrir Sonora en Chrome Android para instalar</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Generate Real Standalone .apk File via Free GitHub Actions (Zero credit card, no publishing) */}
              <div className="p-5 rounded-2xl bg-[#121212] border border-white/10 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#242424] flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      2. Crear archivo .APK real gratis (sin publicar y sin tarjeta)
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                      Este servidor web no incluye Android SDK para compilar un binario <span className="font-mono text-zinc-300">.apk</span> aquí mismo, pero ya dejamos preparados <span className="font-mono text-zinc-300">capacitor.config.json</span> y el compilador automático en la nube gratuita de GitHub (<span className="font-mono text-zinc-300">.github/workflows/build-android-apk.yml</span>) que no pide tarjeta de pago:
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#181818] border border-white/10 space-y-2.5">
                  <p className="text-xs font-semibold text-white">Cómo obtener tu archivo .APK en 3 pasos gratis:</p>
                  <ol className="text-xs text-zinc-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>Conecta tu cuenta gratuita de <strong>GitHub</strong> desde el botón de sincronización y sube el proyecto a un repositorio.</li>
                    <li>En tu repositorio de GitHub, ve a la pestaña <strong>Actions → Build Sonora Android APK → Run workflow</strong>.</li>
                    <li>En ~3 minutos encontrarás el archivo compilado <strong>Sonora.apk</strong> (<strong>Release firmada v1.1.5</strong>) en la pestaña <strong>Releases</strong> con enlace público para que cualquiera lo descargue e instale en Android.</li>
                  </ol>
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
                    <strong>¿No te aparece en Actions?</strong> A veces GitHub omite la carpeta oculta <span className="font-mono">.github</span> al sincronizar. Descarga el archivo abajo, entra a tu repositorio en GitHub → <strong>Add file → Create new file</strong>, pon como nombre exactamente <span className="font-mono select-all">.github/workflows/build-android-apk.yml</span>, pega el contenido y pulsa <strong>Commit changes</strong>.
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-300">O compilar .APK en tu PC con Capacitor (si tienes Android Studio):</span>
                    <button
                      type="button"
                      onClick={handleCopyApkCmd}
                      className="min-h-[32px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      {copiedApkCmd ? <Check className="w-3.5 h-3.5 text-[var(--sonora-accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedApkCmd ? 'Copiado' : 'Copiar comandos'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#0D0D0D] border border-white/10 text-xs font-mono text-zinc-200 overflow-x-auto">
                    <code>{`npm install --legacy-peer-deps && npm run build\nnpm install --legacy-peer-deps @capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7\nnpx cap add android && npx cap sync android\ncd android && ./gradlew assembleDebug`}</code>
                  </pre>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href="/api/apk-workflow"
                    download="build-android-apk.yml"
                    className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar build-android-apk.yml</span>
                  </a>
                  <a
                    href={`/api/android-apk-kit?origin=${encodeURIComponent(originUrl)}`}
                    download="sonora-android-apk-kit.json"
                    className="min-h-[42px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-bold text-white inline-flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
                    <span>Descargar Kit Android TWA / Capacitor</span>
                  </a>
                  <a
                    href="/manifest.webmanifest"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-4 rounded-xl bg-[#181818] border border-white/10 hover:border-white/25 text-xs font-semibold text-zinc-200 inline-flex items-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Ver manifest.webmanifest</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {section === 'architecture' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#121212] rounded-xl">
                  {(
                    [
                      { id: 'tree', label: 'Clean Architecture' },
                      { id: 'db', label: 'Base de Datos (Drift)' },
                      { id: 'manifest', label: 'Permisos Android/iOS' },
                      { id: 'handler', label: 'AudioHandler' },
                    ] as Array<{ id: ArchTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setArchTab(t.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        archTab === t.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[var(--sonora-accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado' : 'Copiar código'}</span>
                </button>
              </div>

              <pre className="p-4 rounded-xl bg-[#0D0D0D] border border-white/10 text-xs font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                <code>{activeCode}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
