import React, { useEffect, useState } from 'react';
import { Cpu, Edit2, Plus, Save, Trash2, X } from 'lucide-react';
import type {
  StreamPlatform,
  StreamTarget,
  StreamTargetInput,
} from '@el-shaddai/database';
import type { EncoderInfo } from '../types/ipc';
import { BrandIcon } from './BrandIcon';

interface StreamTargetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  targets: StreamTarget[];
  encoderInfo: EncoderInfo | null;
  onCreate: (input: StreamTargetInput) => Promise<void>;
  onUpdate: (id: number, input: Partial<StreamTargetInput>) => Promise<void>;
  onToggleEnabled: (target: StreamTarget) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const PLATFORM_DEFAULTS: Record<StreamPlatform, string> = {
  youtube: 'rtmp://a.rtmp.youtube.com/live2',
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/',
  twitch: 'rtmp://live.twitch.tv/app/',
  custom: 'rtmp://',
};

export const StreamTargetsModal: React.FC<StreamTargetsModalProps> = ({
  isOpen,
  onClose,
  targets,
  encoderInfo,
  onCreate,
  onUpdate,
  onToggleEnabled,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [platform, setPlatform] = useState<StreamPlatform>('youtube');
  const [name, setName] = useState('');
  const [rtmpUrl, setRtmpUrl] = useState(PLATFORM_DEFAULTS.youtube);
  const [streamKey, setStreamKey] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setPlatform('youtube');
    setName('');
    setRtmpUrl(PLATFORM_DEFAULTS.youtube);
    setStreamKey('');
  };

  const startEditing = (target: StreamTarget) => {
    setEditingId(target.id);
    setPlatform(target.platform);
    setName(target.name);
    setRtmpUrl(target.rtmp_url);
    setStreamKey(target.stream_key.startsWith('enc:') ? '' : target.stream_key);
  };

  const handlePlatformChange = (next: StreamPlatform) => {
    setPlatform(next);
    if (editingId === null) {
      setRtmpUrl(PLATFORM_DEFAULTS[next]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !rtmpUrl.trim()) return;
    if (editingId === null && !streamKey.trim()) return;

    setSaving(true);
    try {
      if (editingId !== null) {
        const patch: Partial<StreamTargetInput> = {
          platform,
          name: name.trim(),
          rtmp_url: rtmpUrl.trim(),
        };
        if (streamKey.trim()) {
          patch.stream_key = streamKey.trim();
        }
        await onUpdate(editingId, patch);
      } else {
        await onCreate({
          platform,
          name: name.trim(),
          rtmp_url: rtmpUrl.trim(),
          stream_key: streamKey.trim(),
          is_enabled: 1,
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-surface-gray/40 pb-3">
          <div className="flex items-center gap-2.5">
            <BrandIcon name="01-transmision" className="h-6 w-6" />
            <div>
              <h3 className="font-heading text-base font-bold text-text-pure">
                Multistreaming RTMP & Aceleración Hardware
              </h3>
              <p className="text-xs text-slate-400">
                Las claves de transmisión se cifran con Electron safeStorage
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-text-pure"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Encoder Status */}
        <div className="mb-4 flex items-center justify-between rounded-xl border border-surface-gray/50 bg-slate-900/80 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-accent-gold" />
            <span className="font-semibold text-slate-200">Motor FFmpeg:</span>
            <span
              className={
                encoderInfo?.ffmpegAvailable ? 'font-bold text-accent-cyan' : 'font-bold text-amber-400'
              }
            >
              {encoderInfo?.ffmpegAvailable
                ? `Detectado (${encoderInfo.recommended})`
                : 'No encontrado en PATH (instala FFmpeg)'}
            </span>
          </div>
          {encoderInfo && (
            <span className="text-[11px] text-slate-400">
              Disponibles: {encoderInfo.available.join(', ')}
            </span>
          )}
        </div>

        {/* Existing Targets */}
        <div className="mb-4 max-h-52 space-y-2 overflow-y-auto pr-1">
          {targets.map((t) => {
            const isBeingEdited = editingId === t.id;
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                  isBeingEdited
                    ? 'border-accent-gold bg-accent-gold/10'
                    : 'border-surface-gray/40 bg-slate-900/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-accent-blue/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-blue">
                      {t.platform}
                    </span>
                    <span className="truncate font-semibold text-text-pure">{t.name}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                    {t.rtmp_url}
                  </div>
                </div>
                <div className="ml-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditing(t)}
                    className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-accent-gold"
                    title="Editar destino RTMP"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleEnabled(t)}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase ${
                      t.is_enabled
                        ? 'bg-accent-cyan text-midnight'
                        : 'bg-surface-gray/40 text-slate-300'
                    }`}
                  >
                    {t.is_enabled ? 'Activo' : 'Inactivo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingId === t.id) resetForm();
                      onDelete(t.id);
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                    title="Eliminar destino RTMP"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add / Edit Target Form */}
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-12 gap-2.5 rounded-xl border border-surface-gray/40 bg-slate-900/70 p-3.5"
        >
          {editingId !== null && (
            <div className="col-span-12 flex items-center justify-between text-xs text-accent-gold">
              <span className="font-semibold">Editando destino #{editingId}</span>
              <button
                type="button"
                onClick={resetForm}
                className="text-slate-300 underline hover:text-text-pure"
              >
                Cancelar edición
              </button>
            </div>
          )}

          <select
            value={platform}
            onChange={(e) => handlePlatformChange(e.target.value as StreamPlatform)}
            className="col-span-3 rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-2 text-xs text-text-pure"
          >
            <option value="youtube">YouTube</option>
            <option value="facebook">Facebook</option>
            <option value="twitch">Twitch</option>
            <option value="custom">Custom RTMP</option>
          </select>
          <input
            type="text"
            required
            placeholder="Nombre (ej. YouTube Principal)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="col-span-4 rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-2 text-xs text-text-pure"
          />
          <input
            type="password"
            required={editingId === null}
            placeholder={
              editingId !== null
                ? 'Nueva Stream Key (opcional)'
                : 'Stream Key'
            }
            value={streamKey}
            onChange={(e) => setStreamKey(e.target.value)}
            className="col-span-5 rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-2 text-xs text-text-pure"
          />
          <input
            type="text"
            required
            placeholder="RTMP URL"
            value={rtmpUrl}
            onChange={(e) => setRtmpUrl(e.target.value)}
            className="col-span-9 rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-2 font-mono text-xs text-slate-200"
          />
          <button
            type="submit"
            disabled={saving}
            className={`col-span-3 flex items-center justify-center gap-1 rounded-lg py-2 font-heading text-xs font-bold disabled:opacity-50 ${
              editingId !== null
                ? 'bg-accent-gold text-midnight hover:bg-accent-gold/90'
                : 'bg-accent-blue text-text-pure hover:bg-accent-blue/90'
            }`}
          >
            {editingId !== null ? (
              <>
                <Save className="h-3.5 w-3.5" />
                Guardar
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
