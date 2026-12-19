import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Package,
  RefreshCw,
  X,
} from 'lucide-react';
import type { DependencyProgress, DependencyStatus } from '../types/ipc';

interface DependenciesModalProps {
  isOpen: boolean;
  onClose: () => void;
  dependencies: DependencyStatus[];
  onRefresh: () => Promise<void>;
  onInstall: (id: string) => Promise<void>;
}

export const DependenciesModal: React.FC<DependenciesModalProps> = ({
  isOpen,
  onClose,
  dependencies,
  onRefresh,
  onInstall,
}) => {
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<DependencyProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!isOpen || !window.elShaddaiAPI?.onDependencyProgress) return;
    return window.elShaddaiAPI.onDependencyProgress((next) => {
      setProgress(next);
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !installingId) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, installingId, onClose]);

  if (!isOpen) return null;

  const missingRequired = dependencies.filter((d) => d.required && !d.installed);

  const handleInstall = async (id: string) => {
    setInstallingId(id);
    setErrorMsg(null);
    setProgress({
      id,
      status: 'downloading',
      percent: 0,
      message: 'Iniciando descarga...',
    });
    try {
      await onInstall(id);
    } catch (err) {
      setErrorMsg((err as Error).message || 'No se pudo completar la instalación.');
    } finally {
      setInstallingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-surface-gray/40 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-blue/20 text-accent-cyan">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-text-pure">
                Complementos del Sistema
              </h3>
              <p className="text-xs text-slate-400">
                Detecta, descarga e instala componentes necesarios para transmitir en esta PC
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(installingId)}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-text-pure disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {missingRequired.length > 0 && (
          <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <strong>Faltan complementos requeridos</strong> en esta computadora. Descárgalos
              e instálalos automáticamente con un clic para habilitar la transmisión en vivo.
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {dependencies.map((dep) => {
            const isInstallingThis = installingId === dep.id;
            return (
              <div
                key={dep.id}
                className="rounded-xl border border-surface-gray/50 bg-slate-900/70 p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-text-pure">{dep.name}</span>
                      {dep.installed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Instalado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          {dep.required ? 'Falta (Requerido)' : 'Pendiente'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{dep.description}</p>
                    {(dep.version || dep.location) && (
                      <div className="mt-1.5 text-[11px] text-accent-cyan">
                        {dep.version ? `Versión / Soporta: ${dep.version}` : ''}
                        {dep.version && dep.location ? ' • ' : ''}
                        {dep.location ?? ''}
                      </div>
                    )}
                  </div>

                  {!dep.installed && dep.canAutoInstall && (
                    <button
                      type="button"
                      disabled={Boolean(installingId)}
                      onClick={() => handleInstall(dep.id)}
                      className="flex shrink-0 items-center gap-1.5 rounded-xl bg-accent-blue px-3 py-2 font-heading text-xs font-bold text-text-pure shadow-glow-blue hover:bg-accent-blue/90 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isInstallingThis ? 'Instalando...' : 'Descargar e Instalar'}
                    </button>
                  )}
                </div>

                {isInstallingThis && progress && (
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>{progress.message}</span>
                      <span>{progress.percent}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-accent-cyan transition-all duration-200"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-surface-gray/40 pt-3">
          <button
            type="button"
            disabled={refreshing || Boolean(installingId)}
            onClick={async () => {
              setRefreshing(true);
              try {
                await onRefresh();
              } finally {
                setRefreshing(false);
              }
            }}
            className="flex items-center gap-1.5 rounded-xl border border-surface-gray/60 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-accent-cyan hover:text-text-pure disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Volver a comprobar
          </button>

          <button
            type="button"
            disabled={Boolean(installingId)}
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-text-pure hover:bg-slate-700 disabled:opacity-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
