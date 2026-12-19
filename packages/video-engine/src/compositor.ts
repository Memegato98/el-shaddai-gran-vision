export interface CompositorConfig {
  width: number;
  height: number;
  fps: number;
}

export const DEFAULT_COMPOSITOR_CONFIG: CompositorConfig = {
  width: 1920,
  height: 1080,
  fps: 60,
};

export type TransitionMode =
  | 'cut'
  | 'fade'
  | 'slide-left'
  | 'slide-right'
  | 'wipe-left'
  | 'zoom'
  | 'stinger';

export interface CompositorOverlay {
  title: string;
  subtitle?: string | null;
  theme?: 'sacred-gold' | 'electric-blue' | 'radiant-cyan' | string;
}

export interface CompositorLayer {
  id: string;
  type: 'camera' | 'webview' | 'image' | 'overlay' | 'screen' | 'projector' | 'mobile-cam';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  videoElement?: HTMLVideoElement | null;
  imageElement?: HTMLImageElement | null;
}

export interface CompositorSceneInput {
  id: number | string;
  name: string;
  accentColor?: string;
  sourceLabel?: string;
  videoElement?: HTMLVideoElement | null;
  layers?: CompositorLayer[];
  overlay?: CompositorOverlay | null;
  lyricLines?: string[];
  reference?: string;
}

export class SceneCompositor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private currentScene: CompositorSceneInput | null = null;
  private previousScene: CompositorSceneInput | null = null;
  private transitionMode: TransitionMode = 'fade';
  private transitionDurationMs = 300;
  private transitionStartTime = 0;
  private rafId: number | null = null;
  private isRunning = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No se pudo inicializar el contexto 2D del compositor.');
    }
    this.ctx = context;
  }

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    const renderLoop = (now: number) => {
      if (!this.isRunning) return;
      this.renderFrame(now);
      this.rafId = requestAnimationFrame(renderLoop);
    };
    this.rafId = requestAnimationFrame(renderLoop);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setScene(
    nextScene: CompositorSceneInput,
    transition: TransitionMode = 'fade',
    durationMs = 300
  ): void {
    if (transition === 'cut' || !this.currentScene) {
      this.previousScene = null;
      this.currentScene = nextScene;
      this.transitionDurationMs = 0;
      return;
    }

    this.previousScene = this.currentScene;
    this.currentScene = nextScene;
    this.transitionMode = transition;
    this.transitionDurationMs = Math.max(50, durationMs);
    this.transitionStartTime = performance.now();
  }

  public updateOverlay(overlay: CompositorOverlay | null, lyricLines?: string[], reference?: string): void {
    if (!this.currentScene) return;
    this.currentScene = {
      ...this.currentScene,
      overlay,
      lyricLines,
      reference,
    };
  }

  private renderFrame(now: number): void {
    const { width, height } = this.canvas;
    const ctx = this.ctx;

    if (!this.currentScene) {
      this.drawIdleBackground(ctx, width, height);
      return;
    }

    let progress = 1;
    if (this.previousScene && this.transitionDurationMs > 0) {
      progress = Math.min(1, (now - this.transitionStartTime) / this.transitionDurationMs);
      if (progress >= 1) {
        this.previousScene = null;
      }
    }

    if (this.previousScene && progress < 1) {
      const eased = 1 - Math.pow(1 - progress, 3);
      if (this.transitionMode === 'fade') {
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = progress;
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'slide-left') {
        ctx.save();
        ctx.translate(-width * eased, 0);
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.restore();

        ctx.save();
        ctx.translate(width * (1 - eased), 0);
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'slide-right') {
        ctx.save();
        ctx.translate(width * eased, 0);
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.restore();

        ctx.save();
        ctx.translate(-width * (1 - eased), 0);
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'wipe-left') {
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width * eased, height);
        ctx.clip();
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'zoom') {
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.save();
        ctx.globalAlpha = eased;
        const scale = 0.72 + 0.28 * eased;
        ctx.translate((width * (1 - scale)) / 2, (height * (1 - scale)) / 2);
        ctx.scale(scale, scale);
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'stinger') {
        const active = progress < 0.5 ? this.previousScene : this.currentScene;
        this.drawScene(ctx, active, width, height, now);
        this.drawStingerWipe(ctx, width, height, progress);
      } else {
        this.drawScene(ctx, this.currentScene, width, height, now);
      }
    } else {
      this.drawScene(ctx, this.currentScene, width, height, now);
    }
  }

  private drawIdleBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0B132B');
    grad.addColorStop(1, '#111C3D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    scene: CompositorSceneInput,
    width: number,
    height: number,
    now: number
  ): void {
    const visibleLayers = (scene.layers ?? []).filter((l) => l.visible);

    if (visibleLayers.length > 0) {
      this.drawIdleBackground(ctx, width, height);
      const scaleX = width / 1920;
      const scaleY = height / 1080;

      for (const layer of visibleLayers) {
        const lx = layer.x * scaleX;
        const ly = layer.y * scaleY;
        const lw = layer.width * scaleX;
        const lh = layer.height * scaleY;

        if (layer.videoElement && layer.videoElement.readyState >= 2) {
          ctx.drawImage(layer.videoElement, lx, ly, lw, lh);
        } else if (layer.imageElement && layer.imageElement.complete && layer.imageElement.naturalWidth > 0) {
          ctx.drawImage(layer.imageElement, lx, ly, lw, lh);
        } else if (layer.type === 'projector') {
          ctx.fillStyle = 'rgba(11, 19, 43, 0.85)';
          ctx.fillRect(lx, ly, lw, lh);
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.7)';
          ctx.lineWidth = Math.max(1, width * 0.002);
          ctx.strokeRect(lx, ly, lw, lh);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (scene.lyricLines && scene.lyricLines.length > 0) {
            this.drawFittedTextBlock(ctx, {
              rawLines: scene.lyricLines,
              reference: scene.reference,
              boxX: lx + lw * 0.06,
              boxY: ly + lh * 0.1,
              boxW: lw * 0.88,
              boxH: lh * 0.82,
              maxFontSize: Math.max(12, Math.round(lh * 0.13)),
              minFontSize: 9,
            });
          } else {
            ctx.fillStyle = '#D4AF37';
            ctx.font = `700 ${Math.max(11, Math.round(lh * 0.13))}px Montserrat, sans-serif`;
            ctx.fillText('PROYECTOR (Biblia / Himnario)', lx + lw / 2, ly + lh / 2);
          }
        } else {
          ctx.fillStyle =
            layer.type === 'overlay'
              ? 'rgba(212, 175, 55, 0.16)'
              : layer.type === 'webview'
                ? 'rgba(0, 163, 255, 0.18)'
                : 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(lx, ly, lw, lh);
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
          ctx.lineWidth = Math.max(1, width * 0.002);
          ctx.strokeRect(lx, ly, lw, lh);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 ${Math.max(11, Math.round(height * 0.032))}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`[${layer.type.toUpperCase()}] ${layer.label}`, lx + lw / 2, ly + lh / 2);
        }
      }
    } else if (scene.videoElement && scene.videoElement.readyState >= 2) {
      ctx.drawImage(scene.videoElement, 0, 0, width, height);
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0B132B');
      grad.addColorStop(0.55, '#13224A');
      grad.addColorStop(1, '#070D1F');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const pulse = 0.08 + Math.sin(now / 900) * 0.03;
      const radial = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        10,
        width * 0.5,
        height * 0.45,
        width * 0.45
      );
      radial.addColorStop(0, `rgba(0, 229, 255, ${pulse})`);
      radial.addColorStop(1, 'rgba(11, 19, 43, 0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.font = `700 ${Math.round(height * 0.075)}px Montserrat, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.name, width / 2, height * 0.44);

      ctx.fillStyle = '#D4AF37';
      ctx.font = `600 ${Math.round(height * 0.034)}px Inter, sans-serif`;
      ctx.fillText(
        scene.sourceLabel ?? 'Compositor WebGL/Canvas • 1920×1080',
        width / 2,
        height * 0.54
      );
    }

    // Optional lyrics / Bible lines (only draw global bar if no dedicated projector layer already drew them)
    const hasProjectorLayer = visibleLayers.some((l) => l.type === 'projector');
    if (!hasProjectorLayer && scene.lyricLines && scene.lyricLines.length > 0) {
      const boxX = width * 0.06;
      const boxY = height * 0.56;
      const boxW = width * 0.88;
      const boxH = height * 0.34;
      ctx.fillStyle = 'rgba(11, 19, 43, 0.82)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      this.drawFittedTextBlock(ctx, {
        rawLines: scene.lyricLines,
        reference: scene.reference,
        boxX: boxX + boxW * 0.04,
        boxY: boxY + boxH * 0.08,
        boxW: boxW * 0.92,
        boxH: boxH * 0.84,
        maxFontSize: Math.max(14, Math.round(height * 0.048)),
        minFontSize: 10,
      });
    }

    // Lower Third overlay
    if (scene.overlay) {
      const boxX = width * 0.05;
      const boxY = height * 0.79;
      const boxW = width * 0.55;
      const boxH = height * 0.14;
      const borderColor =
        scene.overlay.theme === 'electric-blue'
          ? '#00A3FF'
          : scene.overlay.theme === 'radiant-cyan'
            ? '#00E5FF'
            : '#D4AF37';

      ctx.fillStyle = 'rgba(11, 19, 43, 0.9)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = borderColor;
      ctx.fillRect(boxX, boxY, Math.max(4, width * 0.008), boxH);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#D4AF37';
      ctx.font = `700 ${Math.round(height * 0.038)}px Syne, Montserrat, sans-serif`;
      ctx.fillText(scene.overlay.title, boxX + width * 0.025, boxY + boxH * 0.38);

      if (scene.overlay.subtitle) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `500 ${Math.round(height * 0.026)}px Inter, sans-serif`;
        ctx.fillText(scene.overlay.subtitle, boxX + width * 0.025, boxY + boxH * 0.72);
      }
    }
  }

  private drawFittedTextBlock(
    ctx: CanvasRenderingContext2D,
    opts: {
      rawLines: string[];
      reference?: string;
      boxX: number;
      boxY: number;
      boxW: number;
      boxH: number;
      maxFontSize: number;
      minFontSize: number;
    }
  ): void {
    const { rawLines, reference, boxX, boxY, boxW, boxH, maxFontSize, minFontSize } = opts;
    const refReserve = reference ? Math.max(16, Math.round(boxH * 0.18)) : 0;
    const availH = Math.max(20, boxH - refReserve);

    const wrapLines = (fontSize: number): string[] => {
      ctx.font = `600 ${fontSize}px Montserrat, sans-serif`;
      const wrapped: string[] = [];
      for (const raw of rawLines) {
        const words = raw.trim().split(/\s+/);
        let current = '';
        for (const word of words) {
          const test = current ? `${current} ${word}` : word;
          if (ctx.measureText(test).width <= boxW) {
            current = test;
          } else {
            if (current) wrapped.push(current);
            current = word;
          }
        }
        if (current) wrapped.push(current);
      }
      return wrapped;
    };

    let fontSize = maxFontSize;
    let lines = wrapLines(fontSize);
    while (fontSize > minFontSize && lines.length * (fontSize * 1.28) > availH) {
      fontSize -= 2;
      lines = wrapLines(fontSize);
    }

    const lineHeight = fontSize * 1.25;
    const totalTextH = lines.length * lineHeight;
    const startY = boxY + Math.max(0, (availH - totalTextH) / 2) + lineHeight * 0.5;

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 ${fontSize}px Montserrat, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      if (y <= boxY + availH) {
        ctx.fillText(line, boxX + boxW / 2, y);
      }
    });

    if (reference) {
      const refSize = Math.max(9, Math.round(fontSize * 0.72));
      ctx.fillStyle = '#D4AF37';
      ctx.font = `700 ${refSize}px Inter, sans-serif`;
      ctx.fillText(reference, boxX + boxW / 2, boxY + boxH - refReserve * 0.4);
    }
  }

  private drawStingerWipe(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number
  ): void {
    const bandWidth = width * 0.28;
    const x = -bandWidth + progress * (width + bandWidth * 2);
    const grad = ctx.createLinearGradient(x, 0, x + bandWidth, 0);
    grad.addColorStop(0, 'rgba(0, 163, 255, 0)');
    grad.addColorStop(0.5, 'rgba(212, 175, 55, 0.92)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, bandWidth, height);
  }
}
