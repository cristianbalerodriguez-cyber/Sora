import React, { useState, useEffect } from 'react';
import { X, Upload, Save } from 'lucide-react';
import { MediaItem } from '../types/media';

interface MetadataEditorModalProps {
  track: MediaItem | null;
  onClose: () => void;
  onSave: (updated: MediaItem) => void;
}

export const MetadataEditorModal: React.FC<MetadataEditorModalProps> = ({ track, onClose, onSave }) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [year, setYear] = useState<number>(2026);
  const [genre, setGenre] = useState('');
  const [coverUrl, setCoverUrl] = useState('');

  useEffect(() => {
    if (track) {
      setTitle(track.title);
      setArtist(track.artist);
      setAlbum(track.album);
      setYear(track.year || 2026);
      setGenre(track.genre);
      setCoverUrl(track.coverUrl);
    }
  }, [track]);

  if (!track) return null;

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...track,
      title: title.trim() || track.title,
      artist: artist.trim() || track.artist,
      album: album.trim() || track.album,
      year: Number(year) || track.year,
      genre: genre.trim() || track.genre,
      coverUrl,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg bg-[#181818] border-t md:border border-white/10 rounded-t-3xl md:rounded-2xl p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Editar etiquetas ID3</h2>
            <p className="text-xs text-zinc-400">Actualiza los metadatos guardados en tu biblioteca local</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <img
            src={coverUrl}
            alt={title}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover bg-[#242424] shrink-0"
          />
          <label className="min-h-[44px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>Cambiar carátula</span>
            <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="sm:col-span-2 block">
            <span className="text-xs font-medium text-zinc-400 block mb-1">Título</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
              required
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-400 block mb-1">Artista</span>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
              required
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-400 block mb-1">Álbum</span>
            <input
              type="text"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-400 block mb-1">Género</span>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-400 block mb-1">Año</span>
            <input
              type="number"
              min={1950}
              max={2035}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-[var(--sonora-accent)]"
            />
          </label>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-[#242424] hover:bg-[#303030] text-sm font-semibold text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-sm font-bold text-black flex items-center justify-center gap-2 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>Guardar cambios</span>
          </button>
        </div>
      </form>
    </div>
  );
};
