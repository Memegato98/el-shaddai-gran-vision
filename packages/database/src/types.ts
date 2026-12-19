export interface Bible {
  id: number;
  code: string;
  name: string;
  language: string;
  is_default: number;
}

export interface BibleVerse {
  id: number;
  bible_id: number;
  book_number: number;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface HymnSlide {
  type: 'verse' | 'chorus' | 'bridge';
  label: string;
  lines: string[];
}

export interface Hymn {
  id: number;
  number: number | null;
  title: string;
  category: string;
  author: string | null;
  musical_key: string | null;
  slides_json: string;
  created_at: string;
}

export interface SceneSource {
  id: string;
  type: 'camera' | 'webview' | 'image' | 'overlay' | 'screen' | 'projector' | 'mobile-cam';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  deviceId?: string;
  captureSourceId?: string;
  url?: string;
}

export type TransitionType = 'cut' | 'fade' | 'stinger';

export interface Scene {
  id: number;
  name: string;
  sort_order: number;
  sources_json: string;
  transition_type: TransitionType;
  transition_ms: number;
}

export interface SceneInput {
  name: string;
  sort_order?: number;
  sources_json?: string;
  transition_type?: TransitionType;
  transition_ms?: number;
}

export interface LowerThird {
  id: number;
  title: string;
  subtitle: string | null;
  theme: string;
  config_json: string | null;
  is_favorite: number;
}

export interface LowerThirdInput {
  title: string;
  subtitle?: string | null;
  theme?: string;
  config_json?: string | null;
  is_favorite?: number;
}

export interface HymnImportItem {
  number?: number | null;
  title: string;
  category?: string;
  author?: string | null;
  musical_key?: string | null;
  slides: HymnSlide[];
}

export type StreamPlatform = 'youtube' | 'facebook' | 'twitch' | 'custom';

export interface StreamTarget {
  id: number;
  platform: StreamPlatform;
  name: string;
  rtmp_url: string;
  stream_key: string;
  is_enabled: number;
}

export interface StreamTargetInput {
  platform: StreamPlatform;
  name: string;
  rtmp_url: string;
  stream_key: string;
  is_enabled?: number;
}

export interface Setting {
  key: string;
  value: string;
}

export interface StudioSnapshot {
  bibles: Bible[];
  hymns: Hymn[];
  scenes: Scene[];
  lowerThirds: LowerThird[];
  streamTargets: StreamTarget[];
  settings: Record<string, string>;
}
