import { sampleTimes, type RealFrame } from './model';

const storeKey = 'shelfscan:market07:real';
export type RealState = { source: string; orbit: RealFrame[]; bays: Record<string, { url: string; source: string; at: number }> };

export function loadReal(): RealState {
  try {
    const value = JSON.parse(localStorage.getItem(storeKey) ?? 'null');
    if (value && Array.isArray(value.orbit) && value.bays && typeof value.bays === 'object') return value;
  } catch { /* Start empty. */ }
  return { source: '', orbit: [], bays: {} };
}

export function saveReal(state: RealState) {
  try { localStorage.setItem(storeKey, JSON.stringify(state)); return true; } catch { return false; }
}

export function snapshot(source: HTMLVideoElement | HTMLImageElement, width = 640) {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!w || !h) throw new Error('No picture to capture yet');
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(width, w);
  canvas.height = Math.round(canvas.width * h / w);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .78);
}

function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((done, fail) => {
    const timer = setTimeout(() => fail(new Error('Video seek timed out; try an H.264 MP4')), 8000);
    video.addEventListener('seeked', () => { clearTimeout(timer); done(); }, { once: true });
    video.currentTime = time;
  });
}

export async function sampleClip(video: HTMLVideoElement, count = 12): Promise<RealFrame[]> {
  if (video.readyState < 1) await new Promise((done, fail) => {
    video.addEventListener('loadedmetadata', done, { once: true });
    video.addEventListener('error', () => fail(new Error('This browser cannot decode the clip; record it with drone/record.sh or export H.264')), { once: true });
  });
  video.pause();
  const frames: RealFrame[] = [];
  for (const t of sampleTimes(video.duration, count)) {
    await seek(video, t);
    frames.push({ t, url: snapshot(video, 480) });
  }
  return frames;
}

export async function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
