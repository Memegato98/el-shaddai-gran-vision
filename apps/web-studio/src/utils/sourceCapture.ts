import type { SceneSource } from '@el-shaddai/database';
import type { CompositorLayer } from '@el-shaddai/video-engine';
import { getMobileCamVideoElement } from './mobileCamStreams';

const videoElementCache = new Map<string, HTMLVideoElement>();
const streamCache = new Map<string, MediaStream>();
const imageElementCache = new Map<string, HTMLImageElement>();

function buildCacheKey(src: SceneSource): string {
  if (src.type === 'camera') return `cam:${src.deviceId ?? 'default'}`;
  if (src.type === 'screen') return `screen:${src.captureSourceId ?? 'display'}`;
  if (src.type === 'image') return `img:${src.url ?? src.id}`;
  return src.id;
}

export async function resolveVideoElementForSource(
  src: SceneSource
): Promise<HTMLVideoElement | null> {
  if (!src.visible) return null;
  if (src.type !== 'camera' && src.type !== 'screen') return null;

  const key = buildCacheKey(src);
  const cachedVideo = videoElementCache.get(key);
  if (cachedVideo && cachedVideo.readyState >= 2) {
    return cachedVideo;
  }

  try {
    let stream: MediaStream | undefined = streamCache.get(key);
    if (!stream) {
      if (src.type === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: src.deviceId
            ? { deviceId: { exact: src.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } else if (src.type === 'screen') {
        if (src.captureSourceId) {
          const constraints = {
            audio: false,
            video: {
              mandatory: {
                chromeMediaSource: 'desktop',
                chromeMediaSourceId: src.captureSourceId,
                maxWidth: 1920,
                maxHeight: 1080,
              },
            },
          } as unknown as MediaStreamConstraints;
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } else {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        }
      }

      if (!stream) return null;
      streamCache.set(key, stream);
    }

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.srcObject = stream;
    await video.play();

    videoElementCache.set(key, video);
    return video;
  } catch {
    return null;
  }
}

export function resolveImageElementForSource(src: SceneSource): HTMLImageElement | null {
  if (!src.visible || src.type !== 'image' || !src.url) return null;
  const key = buildCacheKey(src);
  const cached = imageElementCache.get(key);
  if (cached) return cached;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src.url;
  imageElementCache.set(key, img);
  return img;
}

export async function resolveSceneLayers(sources: SceneSource[]): Promise<CompositorLayer[]> {
  return Promise.all(
    sources.map(async (src) => {
      const videoElement = !src.visible
        ? null
        : src.type === 'mobile-cam'
          ? getMobileCamVideoElement(src.captureSourceId ?? src.deviceId)
          : src.type === 'camera' || src.type === 'screen'
            ? await resolveVideoElementForSource(src)
            : null;
      const imageElement =
        src.visible && src.type === 'image' ? resolveImageElementForSource(src) : null;

      return {
        id: src.id,
        type: src.type,
        label: src.label,
        x: src.x,
        y: src.y,
        width: src.width,
        height: src.height,
        visible: src.visible,
        videoElement,
        imageElement,
      };
    })
  );
}

export async function resolveSceneLayersFromJson(sourcesJson: string): Promise<CompositorLayer[]> {
  try {
    const sources = JSON.parse(sourcesJson) as SceneSource[];
    return await resolveSceneLayers(sources);
  } catch {
    return [];
  }
}
