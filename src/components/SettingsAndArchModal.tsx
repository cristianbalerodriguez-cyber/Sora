import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { ACCENT_COLORS, FLUTTER_ARCHITECTURE_DOCS } from '../data/catalog';
import { AppSettings } from '../types/media';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PermissionState, isNativeAndroid, requestBatteryOptimizationExemption } from '../services/nativeAndroid';

interface SettingsAndArchModalProps {
  open: boolean;
  initialSection?: 'settings' | 'apk' | 'architecture';
  settings: AppSettings;
  mediaPermission: PermissionState;
  onRequestMediaPermissions: () => void;
  onChangeSettings: (next: AppSettings) => void;
  onTestAudioDucking: () => void;
  onClose: () => void;
}

type ArchTab = 'tree' | 'db' | 'manifest' | 'handler';

export const SettingsAndArchModal: React.FC<SettingsAndArchModalProps> = ({
  open,
  initialSection = 'settings',
  settings,
  mediaPermission,
  onRequestMediaPermissions,
  onChangeSettings,
  onTestAudioDucking,
  onClose,
}) => {
  const [section, setSection] = useState<'settings' | 'apk' | 'architecture'>(initialSection);
  const [archTab, setArchTab] = useState<ArchTab>('tree');
  const [copied, setCopied] = useState(false);
  const [copiedApkCmd, setCopiedApkCmd] = useState(false);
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
                      Permisos de almacenamiento, MP3 y video
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Permite guardar canciones y videos en tu teléfono (Documents/Sonora) para escucharlos en línea y sin conexión.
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
                    {mediaPermission === 'granted' ? 'Permisos activos' : 'Conceder permisos'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[#121212] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-zinc-400" />
                      Controles fuera de la app (Notificación y pantalla bloqueada)
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Muestra la tarjeta de reproducción con portada, barra de tiempo, favorito, pausa y cierre fuera de Sonora.
                    </p>
                  </div>
                  {isNativeAndroid() ? (
                    <button
                      type="button"
                      onClick={() => requestBatteryOptimizationExemption()}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white whitespace-nowrap shrink-0"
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
                    <li>En ~3 minutos descarga el archivo compilado <strong>sonora-android-apk</strong> (<span className="font-mono text-zinc-200">app-debug.apk</span>) e instálalo directamente en tu teléfono Android.</li>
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
