export function mediaProblem(e) {
  if (!navigator.mediaDevices) return 'Browsers only allow camera and microphone on https:// or http://localhost. Open the app from one of those.';
  if (e?.name === 'NotAllowedError') return 'Permission is blocked. Click the lock icon in the address bar, allow camera and microphone, then retry.';
  if (e?.name === 'NotFoundError') return 'No camera or microphone was found on this device.';
  if (e?.name === 'NotReadableError') return 'The camera or microphone is busy. Close other apps or tabs using it, then retry.';
  return `Could not open camera or microphone (${e?.name || 'unknown error'}).`;
}

// Ask for both; if that fails, take whichever one works.
export async function getMedia() {
  let error;
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  for (const c of [{ video: true, audio }, { video: true }, { audio }]) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(c);
      return { stream, problem: error ? mediaProblem(error) : '' };
    } catch (e) { error ||= e; }
  }
  return { stream: null, problem: mediaProblem(error) };
}
