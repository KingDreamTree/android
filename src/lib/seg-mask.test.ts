import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodeLabelPng, loadLabelMap, mapToPhoto, maskPath, overlayLayout } from './seg-mask.ts';

function crc32(bytes: Uint8Array) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function chunk(type: string, body: Uint8Array) {
  const out = new Uint8Array(12 + body.length); const view = new DataView(out.buffer);
  view.setUint32(0, body.length); out.set([...type].map(ch => ch.charCodeAt(0)), 4); out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}
/** Grayscale (or palette) 8-bit PNG; each row uses the given filter so all unfilter paths are exercised. */
function png(width: number, height: number, pixels: number[], options: { color?: 0 | 3; palette?: number[]; filters?: number[] } = {}) {
  const color = options.color ?? 0;
  const ihdr = new Uint8Array(13); const v = new DataView(ihdr.buffer); v.setUint32(0, width); v.setUint32(4, height); ihdr.set([8, color, 0, 0, 0], 8);
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const filter = options.filters?.[y % options.filters.length] ?? 0; raw[y * (width + 1)] = filter;
    for (let x = 0; x < width; x++) {
      const cur = pixels[y * width + x]; const a = x > 0 ? pixels[y * width + x - 1] : 0; const b = y > 0 ? pixels[(y - 1) * width + x] : 0; const c = x > 0 && y > 0 ? pixels[(y - 1) * width + x - 1] : 0;
      const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const predictor = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      raw[y * (width + 1) + 1 + x] = (cur - predictor) & 0xff;
    }
  }
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)];
  if (color === 3) parts.push(chunk('PLTE', new Uint8Array(options.palette!)));
  parts.push(chunk('IDAT', new Uint8Array(deflateSync(raw))), chunk('IEND', new Uint8Array()));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const W = 6, H = 4;
// label 7 = selected part; 9 = another part; one stray 7 pixel outside the bbox at (5,3)
const PIXELS = [
  0, 7, 7, 0, 9, 0,
  0, 7, 7, 7, 9, 0,
  0, 0, 7, 0, 0, 0,
  0, 0, 0, 0, 0, 7,
];
test('[2] decodes 8-bit grayscale label maps through every PNG filter', () => {
  for (const filter of [0, 1, 2, 3, 4]) {
    const map = decodeLabelPng(png(W, H, PIXELS, { filters: [filter, (filter + 1) % 5] }));
    assert.deepEqual([map.width, map.height], [W, H]);
    assert.deepEqual(Array.from(map.data), PIXELS, `filter ${filter}`);
  }
});
test('[2] palette maps read the palette red value like a browser canvas', () => {
  const map = decodeLabelPng(png(2, 1, [0, 1], { color: 3, palette: [5, 0, 0, 42, 1, 2] }));
  assert.deepEqual(Array.from(map.data), [5, 42]);
});
test('[2] mask covers only the selected label inside its bbox (stray pixels outside are ignored)', () => {
  const map = decodeLabelPng(png(W, H, PIXELS));
  const path = maskPath(map, 7, { x: 0, y: 0, w: 4, h: 3 });
  assert.equal(path, 'M1 0h2v1h-2z' + 'M1 1h3v1h-3z' + 'M2 2h1v1h-1z');
  assert.equal(maskPath(map, 7, { x: 0, y: 0, w: 6, h: 4 }).includes('M5 3h1'), true);
  assert.equal(maskPath(map, 3, { x: 0, y: 0, w: 6, h: 4 }), '');
});
test('[2] the map is stretched over the photo independently on x and y', () => {
  const map = { width: 512, height: 512 };
  const photo = { width: 750, height: 1000 }; // 3:4 photo, square map
  const layout = overlayLayout(map, photo);
  assert.equal(layout.aspect, 0.75, 'the box follows the photo, not the map');
  assert.equal(layout.preserveAspectRatio, 'none');
  assert.equal(layout.viewBox, '0 0 512 512');
  assert.deepEqual(mapToPhoto({ x: 256, y: 256 }, map, photo), { x: 375, y: 500 });
  assert.deepEqual(mapToPhoto({ x: 512, y: 128 }, map, photo), { x: 750, y: 250 });
  assert.equal(overlayLayout(map, null).aspect, 1, 'photo size unknown: map aspect until the photo loads');
});
test('[2] unreadable maps fail (bbox fallback) and are fetched again next time', async () => {
  let calls = 0;
  const bad = async () => { calls++; return new Uint8Array([1, 2, 3]).buffer; };
  await assert.rejects(loadLabelMap('https://storage/map-a.png', bad));
  await assert.rejects(loadLabelMap('https://storage/map-a.png', bad));
  assert.equal(calls, 2);
  const good = async () => { calls++; const bytes = png(W, H, PIXELS); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer; };
  const first = await loadLabelMap('https://storage/map-b.png', good); const second = await loadLabelMap('https://storage/map-b.png', good);
  assert.equal(first, second); assert.equal(calls, 3);
});
test('[R4] a local original whose crop failed is not in map coordinates: no overlay', async () => {
  const { overlayAligned } = await import('./seg-mask.ts');
  assert.equal(overlayAligned({ source: 'server' }), true);
  assert.equal(overlayAligned({ source: 'local', crop: false, cropApplied: false }), true, 'no crop_box: the original is the map frame');
  assert.equal(overlayAligned({ source: 'local', crop: true, cropApplied: true }), true);
  assert.equal(overlayAligned({ source: 'local', crop: true, cropApplied: false }), false);
});
test('[re-upload] clearing the overlay cache after a photo replacement fetches the map again', async () => {
  const { clearLabelMapCache } = await import('./seg-mask.ts');
  let calls = 0;
  const fetcher = async () => { calls++; const bytes = png(W, H, PIXELS); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer; };
  await loadLabelMap('https://storage/map-replace.png', fetcher);
  await loadLabelMap('https://storage/map-replace.png', fetcher);
  assert.equal(calls, 1, 'cached');
  clearLabelMapCache();
  await loadLabelMap('https://storage/map-replace.png', fetcher);
  assert.equal(calls, 2, 'the old decoded map is gone');
});

import { maskPathCached } from './seg-mask.ts';
test('mask path cache: same map/label/bbox reuses the path, a new map does not', () => {
  const map = { width: 3, height: 2, data: new Uint8Array([7, 7, 0, 0, 7, 7]) };
  const bbox = { x: 0, y: 0, w: 3, h: 2 };
  const first = maskPathCached(map, 7, bbox);
  assert.equal(first, maskPath(map, 7, bbox));
  // Mutating the pixels behind the same map object proves the second call came from the cache.
  map.data[0] = 0;
  assert.equal(maskPathCached(map, 7, bbox), first);
  assert.notEqual(maskPathCached(map, 7, { x: 1, y: 0, w: 2, h: 2 }), first);
  const fresh = { width: 3, height: 2, data: new Uint8Array([0, 7, 0, 0, 7, 7]) };
  assert.equal(maskPathCached(fresh, 7, bbox), maskPath(fresh, 7, bbox));
});

import { MASK_PATHS_PER_MAP, clearLabelMapCache, maskPathCacheSize } from './seg-mask.ts';
test('mask path cache is bounded (LRU) and cleared with the map cache (Codex R9)', () => {
  const map = { width: 4, height: 4, data: new Uint8Array(16).fill(1) };
  for (let i = 0; i < MASK_PATHS_PER_MAP + 10; i++) maskPathCached(map, 1, { x: 0, y: 0, w: 1 + (i % 4), h: 1 + Math.floor(i / 4) });
  assert.equal(maskPathCacheSize(map), MASK_PATHS_PER_MAP);
  clearLabelMapCache();
  assert.equal(maskPathCacheSize(map), 0);
});
