import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Maximize2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Scene,
  SceneInput,
  SceneSource,
  TransitionType,
} from '@el-shaddai/database';
import { SceneCompositor } from '@el-shaddai/video-engine';
import type { CaptureSourceInfo, MobileCamInfo } from '../types/ipc';
import { resolveSceneLayers } from '../utils/sourceCapture';
import { BrandIcon } from './BrandIcon';

interface SceneEditorModalProps {
  isOpen: boolean;
  editingScene: Scene | null;
  mobileCams: MobileCamInfo[];
  onClose: () => void;
  onSave: (input: SceneInput, id?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

interface DragInteraction {
  sourceId: string;
  mode: 'move' | 'resize';
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

export const SceneEditorModal: React.FC<SceneEditorModalProps> = ({
  isOpen,
  editingScene,
  mobileCams,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [transitionType, setTransitionType] = useState<TransitionType>('fade');
  const [transitionMs, setTransitionMs] = useState(300);
  const [sources, setSources] = useState<SceneSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const [newSourceType, setNewSourceType] = useState<SceneSource['type']>('camera');
  const [newSourceLabel, setNewSourceLabel] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [selectedCaptureId, setSelectedCaptureId] = useState('');
  const [selectedMobileCamId, setSelectedMobileCamId] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  const [webcams, setWebcams] = useState<MediaDeviceInfo[]>([]);
  const [captureSources, setCaptureSources] = useState<CaptureSourceInfo[]>([]);
  const [saving, setSaving] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const compositorRef = useRef<SceneCompositor | null>(null);
  const dragRef = useRef<DragInteraction | null>(null);

  const loadDevices = useCallback(async () => {
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cams = devices.filter((d) => d.kind === 'videoinput');
        setWebcams(cams);
        if (cams[0] && !selectedDeviceId) {
          setSelectedDeviceId(cams[0].deviceId);
        }
      }
    } catch {
      // Ignore permission/device errors
    }

    try {
      if (window.elShaddaiAPI?.getCaptureSources) {
        const list = await window.elShaddaiAPI.getCaptureSources();
        setCaptureSources(list);
        if (list[0] && !selectedCaptureId) {
          setSelectedCaptureId(list[0].id);
        }
      }
    } catch {
      // Ignore capture errors
    }
  }, [selectedCaptureId, selectedDeviceId]);

  useEffect(() => {
    if (!isOpen) return;
    loadDevices();

    if (editingScene) {
      setName(editingScene.name);
      setSortOrder(editingScene.sort_order);
      setTransitionType(editingScene.transition_type);
      setTransitionMs(editingScene.transition_ms);
      try {
        const parsed = JSON.parse(editingScene.sources_json) as SceneSource[];
        setSources(parsed);
        setSelectedSourceId(parsed[0]?.id ?? null);
      } catch {
        setSources([]);
        setSelectedSourceId(null);
      }
    } else {
      setName('');
      setSortOrder(10);
      setTransitionType('fade');
      setTransitionMs(300);
      setSources([]);
      setSelectedSourceId(null);
    }
    setNewSourceLabel('');
    setSourceUrl('');
  }, [editingScene, isOpen, loadDevices]);

  // Initialize live SceneCompositor inside modal preview
  useEffect(() => {
    if (!isOpen || !previewCanvasRef.current) return;
    const compositor = new SceneCompositor(previewCanvasRef.current);
    compositorRef.current = compositor;
    compositor.start();
    return () => {
      compositor.stop();
      compositorRef.current = null;
    };
  }, [isOpen]);

  // Sync live sources & coordinates into the modal preview canvas
  useEffect(() => {
    if (!isOpen || !compositorRef.current) return;
    let cancelled = false;
    resolveSceneLayers(sources).then((layers) => {
      if (cancelled || !compositorRef.current) return;
      compositorRef.current.setScene(
        {
          id: editingScene?.id ?? 'preview-draft',
          name: name || 'Nueva Escena',
          sourceLabel: 'Vista Previa Interactiva • Arrastra para mover',
          layers,
        },
        'cut',
        0
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, sources, name, editingScene?.id]);

  // Global mousemove/mouseup for smooth drag & resize
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      const container = previewContainerRef.current;
      if (!drag || !container) return;

      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dx = ((e.clientX - drag.startClientX) / rect.width) * 1920;
      const dy = ((e.clientY - drag.startClientY) / rect.height) * 1080;

      setSources((prev) =>
        prev.map((s) => {
          if (s.id !== drag.sourceId) return s;
          if (drag.mode === 'move') {
            return {
              ...s,
              x: Math.round(Math.max(0, Math.min(1920 - s.width, drag.origX + dx))),
              y: Math.round(Math.max(0, Math.min(1080 - s.height, drag.origY + dy))),
            };
          }
          return {
            ...s,
            width: Math.round(Math.max(160, Math.min(1920 - s.x, drag.origW + dx))),
            height: Math.round(Math.max(90, Math.min(1080 - s.y, drag.origH + dy))),
          };
        })
      );
    };

    const handleMouseUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isOpen]);

  const selectedSource = useMemo(
    () => sources.find((s) => s.id === selectedSourceId) ?? null,
    [sources, selectedSourceId]
  );

  if (!isOpen) return null;

  const updateSelectedGeometry = (patch: Partial<Pick<SceneSource, 'x' | 'y' | 'width' | 'height'>>) => {
    if (!selectedSourceId) return;
    setSources((prev) =>
      prev.map((s) => (s.id === selectedSourceId ? { ...s, ...patch } : s))
    );
  };

  const moveLayerOrder = (direction: 'up' | 'down') => {
    if (!selectedSourceId) return;
    setSources((prev) => {
      const idx = prev.findIndex((s) => s.id === selectedSourceId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      if (item) copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const handleAddSource = () => {
    let label = newSourceLabel.trim();
    if (!label) {
      if (newSourceType === 'camera') {
        const cam = webcams.find((c) => c.deviceId === selectedDeviceId);
        label = cam?.label || 'Cámara Web';
      } else if (newSourceType === 'screen') {
        const cap = captureSources.find((c) => c.id === selectedCaptureId);
        label = cap?.name || 'Captura de Pantalla';
      } else if (newSourceType === 'mobile-cam') {
        const mc = mobileCams.find((c) => c.id === selectedMobileCamId) ?? mobileCams[0];
        label = mc?.name || 'Cámara Móvil QR';
      } else if (newSourceType === 'webview') {
        label = sourceUrl.trim() || 'Fuente Web';
      } else if (newSourceType === 'projector') {
        label = 'Proyector (Biblia / Himnario)';
      } else {
        label = newSourceType === 'image' ? 'Imagen / Fondo' : 'Overlay';
      }
    }

    const isFirst = sources.length === 0;
    const nextSource: SceneSource = {
      id: `${newSourceType}-${Date.now()}`,
      type: newSourceType,
      label,
      x: isFirst ? 0 : 1280,
      y: isFirst ? 0 : 660,
      width: isFirst ? 1920 : 580,
      height: isFirst ? 1080 : 360,
      visible: true,
      ...(newSourceType === 'camera' && selectedDeviceId
        ? { deviceId: selectedDeviceId }
        : {}),
      ...(newSourceType === 'screen' && selectedCaptureId
        ? { captureSourceId: selectedCaptureId }
        : {}),
      ...(newSourceType === 'mobile-cam' && (selectedMobileCamId || mobileCams[0]?.id)
        ? { captureSourceId: selectedMobileCamId || mobileCams[0]!.id }
        : {}),
      ...((newSourceType === 'webview' || newSourceType === 'image') && sourceUrl.trim()
        ? { url: sourceUrl.trim() }
        : {}),
    };

    setSources((prev) => [...prev, nextSource]);
    setSelectedSourceId(nextSource.id);
    setNewSourceLabel('');
    setSourceUrl('');
  };

  const handleToggleSource = (id: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s))
    );
  };

  const handleRemoveSource = (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id));
    if (selectedSourceId === id) setSelectedSourceId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          sort_order: sortOrder,
          transition_type: transitionType,
          transition_ms: transitionType === 'cut' ? 0 : transitionMs,
          sources_json: JSON.stringify(sources),
        },
        editingScene?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex shrink-0 items-center justify-between border-b border-surface-gray/40 pb-3">
          <div className="flex items-center gap-2.5">
            <BrandIcon name="10-escenas" className="h-6 w-6" />
            <div>
              <h3 className="font-heading text-base font-bold text-text-pure">
                {editingScene ? `Editor Visual de Escena: ${editingScene.name}` : 'Nueva Escena'}
              </h3>
              <p className="text-xs text-slate-400">
                Arrastra y redimensiona las fuentes directamente sobre la vista previa 16:9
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

        <form onSubmit={handleSubmit} className="grid min-h-0 flex-1 grid-cols-12 gap-5 overflow-y-auto">
          {/* Left Column: Interactive 16:9 Live Preview */}
          <div className="col-span-12 flex flex-col gap-3 lg:col-span-7">
            <div
              ref={previewContainerRef}
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-accent-cyan/50 bg-black select-none"
            >
              <canvas
                ref={previewCanvasRef}
                width={960}
                height={540}
                className="h-full w-full"
              />

              {/* Interactive Drag/Resize Layer Handles */}
              {sources
                .filter((s) => s.visible)
                .map((src) => {
                  const isSelected = src.id === selectedSourceId;
                  return (
                    <div
                      key={src.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedSourceId(src.id);
                        dragRef.current = {
                          sourceId: src.id,
                          mode: 'move',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: src.x,
                          origY: src.y,
                          origW: src.width,
                          origH: src.height,
                        };
                      }}
                      style={{
                        left: `${(src.x / 1920) * 100}%`,
                        top: `${(src.y / 1080) * 100}%`,
                        width: `${(src.width / 1920) * 100}%`,
                        height: `${(src.height / 1080) * 100}%`,
                      }}
                      className={`absolute cursor-move transition-colors ${
                        isSelected
                          ? 'border-2 border-accent-cyan bg-accent-cyan/10 shadow-[0_0_0_1px_rgba(0,229,255,0.4)]'
                          : 'border border-dashed border-white/25 hover:border-accent-gold/70'
                      }`}
                    >
                      <span
                        className={`inline-block rounded-br px-1.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-accent-cyan text-midnight'
                            : 'bg-midnight/80 text-slate-200'
                        }`}
                      >
                        {src.label}
                      </span>

                      {isSelected && (
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            dragRef.current = {
                              sourceId: src.id,
                              mode: 'resize',
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: src.x,
                              origY: src.y,
                              origW: src.width,
                              origH: src.height,
                            };
                          }}
                          title="Arrastra para redimensionar"
                          className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-midnight bg-accent-gold"
                        />
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Geometry & Layout Presets for Selected Source */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-gray/40 bg-slate-900/70 p-3 text-xs">
              {selectedSource ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedGeometry({ x: 0, y: 0, width: 1920, height: 1080 })
                      }
                      className="flex items-center gap-1 rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-accent-cyan"
                    >
                      <Maximize2 className="h-3 w-3 text-accent-cyan" />
                      Pantalla Completa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedGeometry({ x: 1320, y: 680, width: 540, height: 340 })
                      }
                      className="rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-accent-cyan"
                    >
                      PiP Der.
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedGeometry({ x: 60, y: 680, width: 540, height: 340 })
                      }
                      className="rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-accent-cyan"
                    >
                      PiP Izq.
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerOrder('up')}
                      className="rounded-lg border border-surface-gray/50 bg-midnight p-1.5 text-slate-200 hover:border-accent-gold"
                      title="Subir capa (al frente)"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerOrder('down')}
                      className="rounded-lg border border-surface-gray/50 bg-midnight p-1.5 text-slate-200 hover:border-accent-gold"
                      title="Bajar capa (atrás)"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="font-mono text-[11px] text-accent-cyan">
                    X:{selectedSource.x} Y:{selectedSource.y} • {selectedSource.width}×
                    {selectedSource.height}
                  </div>
                </>
              ) : (
                <span className="text-slate-400">
                  Haz clic en una fuente sobre el Preview para moverla o redimensionarla.
                </span>
              )}
            </div>
          </div>

          {/* Right Column: Scene Metadata + Sources Configurator */}
          <div className="col-span-12 flex flex-col gap-3 lg:col-span-5">
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-6">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Predicación"
                  className="w-full rounded-lg border border-surface-gray/60 bg-slate-900 px-3 py-2 text-xs text-text-pure focus:border-accent-cyan focus:outline-none"
                />
              </div>

              <div className="col-span-3">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Transición
                </label>
                <select
                  value={transitionType}
                  onChange={(e) => setTransitionType(e.target.value as TransitionType)}
                  className="w-full rounded-lg border border-surface-gray/60 bg-slate-900 px-2 py-2 text-xs text-text-pure"
                >
                  <option value="fade">Fade</option>
                  <option value="cut">Cut</option>
                  <option value="stinger">Stinger</option>
                </select>
              </div>

              <div className="col-span-3">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  ms
                </label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  step={50}
                  disabled={transitionType === 'cut'}
                  value={transitionType === 'cut' ? 0 : transitionMs}
                  onChange={(e) => setTransitionMs(Number(e.target.value))}
                  className="w-full rounded-lg border border-surface-gray/60 bg-slate-900 px-2 py-2 text-xs text-text-pure disabled:opacity-40"
                />
              </div>
            </div>

            {/* Sources List */}
            <div className="flex flex-1 flex-col rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-heading text-xs font-bold uppercase tracking-wider text-accent-cyan">
                  Capas / Fuentes ({sources.length})
                </span>
                <button
                  type="button"
                  onClick={loadDevices}
                  className="flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-accent-cyan"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refrescar
                </button>
              </div>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {sources.map((src) => {
                  const isSelected = src.id === selectedSourceId;
                  return (
                    <div
                      key={src.id}
                      onClick={() => setSelectedSourceId(src.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
                        isSelected
                          ? 'border-accent-cyan bg-accent-cyan/15'
                          : 'border-surface-gray/40 bg-midnight/85 hover:border-surface-gray'
                      }`}
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <span className="shrink-0 rounded bg-accent-blue/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-blue">
                          {src.type}
                        </span>
                        <span
                          className={`truncate ${
                            src.visible ? 'text-text-pure' : 'text-slate-500 line-through'
                          }`}
                        >
                          {src.label}
                        </span>
                      </div>
                      <div className="ml-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSource(src.id);
                          }}
                          className="rounded p-1 text-slate-300 hover:bg-slate-800"
                        >
                          {src.visible ? (
                            <Eye className="h-3.5 w-3.5 text-accent-cyan" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveSource(src.id);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Source */}
              <div className="space-y-2 rounded-xl border border-surface-gray/50 bg-midnight/85 p-2.5">
                <div className="flex gap-2">
                  <select
                    value={newSourceType}
                    onChange={(e) => setNewSourceType(e.target.value as SceneSource['type'])}
                    className="flex-1 rounded-lg border border-surface-gray/50 bg-slate-900 px-2 py-1.5 text-xs font-semibold text-accent-gold"
                  >
                    <option value="camera">Cámara Web</option>
                    <option value="mobile-cam">Cámara Móvil QR (Wi-Fi)</option>
                    <option value="screen">Pantalla / Ventana</option>
                    <option value="projector">Proyector (Biblia / Himnario)</option>
                    <option value="webview">Fuente Web (URL)</option>
                    <option value="image">Imagen / Fondo</option>
                    <option value="overlay">Overlay</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddSource}
                    className="flex items-center gap-1 rounded-lg border border-accent-cyan/60 bg-accent-cyan/20 px-3 py-1.5 text-xs font-bold text-accent-cyan hover:bg-accent-cyan/30"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar
                  </button>
                </div>

                <input
                  type="text"
                  value={newSourceLabel}
                  onChange={(e) => setNewSourceLabel(e.target.value)}
                  placeholder="Nombre fuente (opcional)"
                  className="w-full rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs text-text-pure"
                />

                {newSourceType === 'camera' && (
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="w-full rounded-lg border border-surface-gray/50 bg-slate-900 px-2 py-1.5 text-xs text-text-pure"
                  >
                    {webcams.length === 0 ? (
                      <option value="">Cámara predeterminada</option>
                    ) : (
                      webcams.map((cam, idx) => (
                        <option key={cam.deviceId || idx} value={cam.deviceId}>
                          {cam.label || `Cámara ${idx + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                )}

                {newSourceType === 'mobile-cam' && (
                  <select
                    value={selectedMobileCamId || mobileCams[0]?.id || ''}
                    onChange={(e) => setSelectedMobileCamId(e.target.value)}
                    className="w-full rounded-lg border border-surface-gray/50 bg-slate-900 px-2 py-1.5 text-xs text-text-pure"
                  >
                    {mobileCams.length === 0 ? (
                      <option value="">Ninguna cámara QR conectada aún</option>
                    ) : (
                      mobileCams.map((mc) => (
                        <option key={mc.id} value={mc.id}>
                          {mc.name} ({mc.id})
                        </option>
                      ))
                    )}
                  </select>
                )}

                {newSourceType === 'screen' && captureSources.length > 0 && (
                  <div className="grid max-h-28 grid-cols-3 gap-1.5 overflow-y-auto">
                    {captureSources.map((cap) => (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => setSelectedCaptureId(cap.id)}
                        className={`overflow-hidden rounded border p-1 text-left ${
                          cap.id === selectedCaptureId
                            ? 'border-accent-cyan bg-accent-cyan/15'
                            : 'border-surface-gray/40 bg-slate-900'
                        }`}
                      >
                        <img
                          src={cap.thumbnailDataUrl}
                          alt={cap.name}
                          className="aspect-video w-full rounded object-cover"
                        />
                        <div className="mt-0.5 truncate text-[9px] text-text-pure">
                          {cap.name}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {(newSourceType === 'webview' || newSourceType === 'image') && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder={
                        newSourceType === 'webview' ? 'https://...' : 'URL o Archivo'
                      }
                      className="flex-1 rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs text-text-pure"
                    />
                    {newSourceType === 'image' && (
                      <label className="cursor-pointer rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200">
                        Archivo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setSourceUrl(reader.result);
                                if (!newSourceLabel) setNewSourceLabel(file.name);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {editingScene && onDelete ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(editingScene.id);
                    onClose();
                  }}
                  className="flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </button>
              ) : (
                <div />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-surface-gray/60 px-3.5 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-xl bg-accent-blue px-4 py-2 font-heading text-xs font-bold text-text-pure shadow-glow-blue disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Guardando...' : 'Guardar Escena'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
