import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { LowerThird, LowerThirdInput } from '@el-shaddai/database';

interface LowerThirdEditorModalProps {
  isOpen: boolean;
  editingItem: LowerThird | null;
  onClose: () => void;
  onSave: (input: LowerThirdInput, id?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export const LowerThirdEditorModal: React.FC<LowerThirdEditorModalProps> = ({
  isOpen,
  editingItem,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [theme, setTheme] = useState('sacred-gold');
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingItem) {
      setTitle(editingItem.title);
      setSubtitle(editingItem.subtitle ?? '');
      setTheme(editingItem.theme || 'sacred-gold');
      setIsFavorite(Boolean(editingItem.is_favorite));
    } else {
      setTitle('');
      setSubtitle('');
      setTheme('sacred-gold');
      setIsFavorite(false);
    }
  }, [editingItem, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          theme,
          is_favorite: isFavorite ? 1 : 0,
        },
        editingItem?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-heading text-base font-bold text-text-pure">
            {editingItem ? 'Editar Lower Third' : 'Nuevo Lower Third'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-text-pure"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Título Principal *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Pastor Juan Pérez"
              className="w-full rounded-xl border border-surface-gray/60 bg-slate-900 px-3 py-2 text-sm text-text-pure focus:border-accent-cyan focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Subtítulo
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ej. Mensaje Principal — Domingo"
              className="w-full rounded-xl border border-surface-gray/60 bg-slate-900 px-3 py-2 text-sm text-text-pure focus:border-accent-cyan focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Tema Visual
            </label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="w-full rounded-xl border border-surface-gray/60 bg-slate-900 px-3 py-2 text-sm text-text-pure focus:border-accent-cyan focus:outline-none"
            >
              <option value="sacred-gold">Sacred Gold (#D4AF37)</option>
              <option value="electric-blue">Electric Blue (#00A3FF)</option>
              <option value="radiant-cyan">Radiant Cyan (#00E5FF)</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="h-4 w-4 rounded border-surface-gray accent-accent-gold"
            />
            Marcar como favorito (aparece primero)
          </label>

          <div className="flex items-center justify-between pt-2">
            {editingItem && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(editingItem.id);
                  onClose();
                }}
                className="flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
              >
                <Trash2 className="h-4 w-4" />
                Eliminar
              </button>
            ) : (
              <div />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-surface-gray/60 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-text-pure"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-accent-blue px-4 py-2 font-heading text-xs font-bold text-text-pure shadow-glow-blue hover:bg-accent-blue/90 disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
