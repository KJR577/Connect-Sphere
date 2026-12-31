import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

export const BACKGROUNDS = [['none', 'None'], ['blur', 'Blur'], ['office', 'Office'], ['library', 'Library'], ['studio', 'Studio']];
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

function scene(kind, w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d');
  const box = (color, a, b, d, e) => { x.fillStyle = color; x.fillRect(a * w, b * h, d * w, e * h); };
  if (kind === 'office') {
    box('#d9d4c9', 0, 0, 1, 1); box('#a9c4d6', 0.06, 0.08, 0.34, 0.6); box('#f3efe6', 0.22, 0.08, 0.015, 0.6); box('#6b5844', 0, 0.82, 1, 0.18);
  } else if (kind === 'library') {
    box('#3b2a20', 0, 0, 1, 1);
    const colors = ['#8a3b32', '#c9a962', '#2f5d50', '#34507a', '#d8cbb0'];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 32; i++) box(colors[(i * 7 + row) % 5], i / 32, row * 0.25 + 0.04 + (i % 3) * 0.01, 0.024, 0.19 - (i % 3) * 0.01);
      box('#21160f', 0, row * 0.25 + 0.23, 1, 0.02);
    }
  } else {
    const g = x.createRadialGradient(w / 2, h / 3, 20, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, '#2c4570'); g.addColorStop(1, '#0b1426');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  return c;
}

export async function createBackground(cameraTrack, mode) {
  const files = await FilesetResolver.forVisionTasks(WASM);
  const seg = await ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', outputConfidenceMasks: true,
  });
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: new MediaStream([cameraTrack]) });
  await video.play();
  const w = video.videoWidth || 640, h = video.videoHeight || 480;
  const out = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = out.getContext('2d');
  const mask = document.createElement('canvas');
  const scenes = {};
  let current = mode;
  const draw = () => {
    seg.segmentForVideo(video, performance.now(), (res) => {
      const m = res.confidenceMasks[0];
      const data = m.getAsFloat32Array();
      mask.width = m.width; mask.height = m.height;
      const img = new ImageData(m.width, m.height);
      for (let i = 0; i < data.length; i++) img.data[i * 4 + 3] = data[i] * 255;
      mask.getContext('2d').putImageData(img, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(mask, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(video, 0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-over';
      if (current === 'blur') { ctx.filter = 'blur(14px)'; ctx.drawImage(video, 0, 0, w, h); ctx.filter = 'none'; }
      else ctx.drawImage((scenes[current] ||= scene(current, w, h)), 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    });
  };
  draw();
  const timer = setInterval(draw, 40);
  const track = out.captureStream(25).getVideoTracks()[0];
  return {
    track,
    set: (m) => { current = m; },
    stop: () => { clearInterval(timer); track.stop(); video.srcObject = null; seg.close(); },
  };
}
