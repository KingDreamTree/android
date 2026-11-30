// Segmentation overlay, same result as the web canvas compositing (ComparisonAnalysisScreen PhotoWithOverlay):
// the label map (8-bit grayscale PNG, pixel = label_value) is stretched over the whole displayed photo,
// and only pixels of the selected part inside its bbox are painted. Pure JS: no React Native imports.
import { unzlibSync } from 'fflate';

export type LabelMap = { width: number; height: number; data: Uint8Array /* first channel per pixel */ };

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/**
 * Decodes the first channel of a non-interlaced 8-bit PNG (what a browser canvas reports as `data[i]`).
 * Palette images are resolved to the palette's red value, matching the web.
 */
export function decodeLabelPng(bytes: Uint8Array): LabelMap {
  if (bytes.length < 8 || SIGNATURE.some((v, i) => bytes[i] !== v)) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, depth = 0, color = -1, interlace = 0;
  let palette: Uint8Array | null = null;
  const idat: Uint8Array[] = []; let idatLength = 0;
  for (let offset = 8; offset + 8 <= bytes.length;) {
    const length = view.getUint32(offset); const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') { width = view.getUint32(offset + 8); height = view.getUint32(offset + 12); depth = body[8]; color = body[9]; interlace = body[12]; }
    else if (type === 'PLTE') palette = body;
    else if (type === 'IDAT') { idat.push(body); idatLength += body.length; }
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = CHANNELS[color];
  if (!width || !height || depth !== 8 || !channels || interlace !== 0) throw new Error('unsupported PNG');
  const compressed = new Uint8Array(idatLength); let at = 0;
  for (const part of idat) { compressed.set(part, at); at += part.length; }
  const raw = unzlibSync(compressed);
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) throw new Error('truncated PNG');
  const data = new Uint8Array(width * height);
  let previous = new Uint8Array(stride); let line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]; const src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i]; const a = i >= channels ? line[i - channels] : 0; const b = previous[i]; const c = i >= channels ? previous[i - channels] : 0;
      let value: number;
      switch (filter) {
        case 0: value = x; break;
        case 1: value = x + a; break;
        case 2: value = x + b; break;
        case 3: value = x + ((a + b) >> 1); break;
        case 4: { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); value = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); break; }
        default: throw new Error('bad PNG filter');
      }
      line[i] = value & 0xff;
    }
    for (let px = 0; px < width; px++) {
      const v = line[px * channels];
      data[y * width + px] = color === 3 ? (palette?.[v * 3] ?? 0) : v;
    }
    [previous, line] = [line, previous];
  }
  return { width, height, data };
}

/**
 * SVG path (map coordinates) covering pixels equal to `labelValue` inside `bbox`, one rectangle per horizontal run.
 * The bbox limit is the web's noise filter for stray detections.
 */
export function maskPath(map: LabelMap, labelValue: number, bbox: { x: number; y: number; w: number; h: number }): string {
  const x0 = Math.max(0, Math.floor(bbox.x)), y0 = Math.max(0, Math.floor(bbox.y));
  const x1 = Math.min(map.width, Math.ceil(bbox.x + bbox.w)), y1 = Math.min(map.height, Math.ceil(bbox.y + bbox.h));
  const parts: string[] = [];
  for (let y = y0; y < y1; y++) {
    let start = -1;
    for (let x = x0; x <= x1; x++) {
      const hit = x < x1 && map.data[y * map.width + x] === labelValue;
      if (hit && start < 0) start = x;
      else if (!hit && start >= 0) { parts.push(`M${start} ${y}h${x - start}v1h${start - x}z`); start = -1; }
    }
  }
  return parts.join('');
}

/**
 * maskPath with a cache keyed by map identity, label and bbox (Codex K). Switching parts back and forth, or a
 * refresh that hands over the same decoded map, reuses the path instead of re-scanning every pixel run on the JS thread.
 * A WeakMap keyed by the map object: a new decode (new URL / cleared cache) gets fresh entries and old maps are collectable.
 */
let pathCache = new WeakMap<LabelMap, Map<string, string>>();
/** Paths kept per decoded map (least recently used dropped first, Codex R9). */
export const MASK_PATHS_PER_MAP = 32;
export function maskPathCached(map: LabelMap, labelValue: number, bbox: { x: number; y: number; w: number; h: number }): string {
  let paths = pathCache.get(map);
  if (!paths) { paths = new Map(); pathCache.set(map, paths); }
  const key = `${labelValue}|${bbox.x},${bbox.y},${bbox.w},${bbox.h}`;
  let path = paths.get(key);
  if (path === undefined) {
    path = maskPath(map, labelValue, bbox);
    if (paths.size >= MASK_PATHS_PER_MAP) paths.delete(paths.keys().next().value!);
  } else paths.delete(key); // refresh recency
  paths.set(key, path);
  return path;
}
/** Number of cached paths for a map (tests / diagnostics). */
export function maskPathCacheSize(map: LabelMap): number { return pathCache.get(map)?.size ?? 0; }

/**
 * Overlay geometry. The box takes the displayed photo's aspect ratio and the map is stretched to it
 * independently on x and y (sx = photoW / mapW, sy = photoH / mapH), exactly like the web canvas.
 */
export function overlayLayout(map: { width: number; height: number }, photo?: { width?: number | null; height?: number | null } | null) {
  const w = photo?.width || 0, h = photo?.height || 0;
  const aspect = w > 0 && h > 0 ? w / h : map.width / map.height;
  return { aspect, viewBox: `0 0 ${map.width} ${map.height}`, preserveAspectRatio: 'none' as const };
}

/**
 * Whether the displayed photo is in the map's coordinate space (R4). Server photos are already cropped/mirrored;
 * a local original matches only after its crop_box (and flip) was applied. A failed crop must hide the overlay.
 */
export function overlayAligned(photo: { source: 'server' } | { source: 'local'; crop: boolean; cropApplied: boolean }) {
  return photo.source === 'server' || !photo.crop || photo.cropApplied;
}

/** Where a map pixel lands on the displayed photo (for checks and hit-testing). */
export function mapToPhoto(point: { x: number; y: number }, map: { width: number; height: number }, photo: { width: number; height: number }) {
  return { x: point.x * photo.width / map.width, y: point.y * photo.height / map.height };
}

export function parseHex(hex: string | null | undefined, fallback = '#E52F28') {
  return /^#[0-9a-fA-F]{6}$/.test(hex || '') ? hex! : fallback;
}

/** Overlay alpha used by the web (150 / 255). */
export const MASK_OPACITY = 150 / 255;

const cache = new Map<string, Promise<LabelMap>>();
/** Drop decoded maps (photos were replaced: old overlays must not come back). */
export function clearLabelMapCache() { cache.clear(); pathCache = new WeakMap(); }
/** Decoded maps kept at most (oldest URL dropped first). */
export const LABEL_MAPS_MAX = 8;
/** Downloads and decodes a map once per URL (signed URLs are unique per issue). */
export function loadLabelMap(url: string, fetchBytes: (url: string) => Promise<ArrayBuffer>): Promise<LabelMap> {
  let entry = cache.get(url);
  if (!entry) {
    entry = fetchBytes(url).then(buffer => decodeLabelPng(new Uint8Array(buffer)));
    entry.catch(() => cache.delete(url));
    if (cache.size >= LABEL_MAPS_MAX) cache.delete(cache.keys().next().value!);
    cache.set(url, entry);
  }
  return entry;
}
