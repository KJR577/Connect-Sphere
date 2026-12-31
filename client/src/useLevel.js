import { useEffect, useState } from 'react';
// true while the stream's microphone is picking up sound
export default function useLevel(stream) {
  const [on, setOn] = useState(false);
  const id = stream?.getAudioTracks()[0]?.id;
  useEffect(() => {
    if (!id) return setOn(false);
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(an);
    ctx.resume();
    const data = new Uint8Array(an.fftSize);
    const t = setInterval(() => {
      an.getByteTimeDomainData(data);
      setOn(data.some((v) => Math.abs(v - 128) > 8));
    }, 150);
    return () => { clearInterval(t); ctx.close(); };
  }, [stream, id]);
  return on;
}
