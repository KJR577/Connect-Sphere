import { useEffect, useRef } from 'react';
import useLevel from '../useLevel.js';

export default function Tile({ stream, name, local, audio = true, video = true, hand, sharing, silent, hidden, avatar }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  const speaking = useLevel(stream) && audio && !silent;
  const showVideo = !!stream && stream.getVideoTracks().length > 0 && video;
  return (
    <div className={`tile ${speaking ? 'speaking' : ''}`} style={hidden ? { display: 'none' } : undefined}>
      <video ref={ref} autoPlay playsInline muted={local || silent} className={local && !sharing ? 'mirror' : ''} style={{ display: showVideo ? 'block' : 'none' }} />
      {!showVideo && avatar && <img className="avatar" src={avatar} alt="" />}
      {!showVideo && !avatar && <div className="avatar">{(name || '?')[0].toUpperCase()}</div>}
      <div className="label">{name}{local && ' (You)'} {!audio && '🔇'} {hand && '✋'} {sharing && '🖥️'}</div>
    </div>
  );
}
