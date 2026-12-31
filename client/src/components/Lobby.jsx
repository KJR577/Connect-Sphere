import { useEffect, useRef, useState } from 'react';
import useLevel from '../useLevel.js';
import { getMedia } from '../media.js';
import { BACKGROUNDS } from '../background.js';

export default function Lobby({ info, isHost, password, setPassword, onJoin, onCancel }) {
  const video = useRef(null);
  const [media, setMedia] = useState({ stream: null, problem: '' });
  const [tries, setTries] = useState(0);
  const [bg, setBg] = useState('none');
  useEffect(() => {
    let dead = false, stream;
    getMedia().then((m) => {
      stream = m.stream;
      if (dead) return stream?.getTracks().forEach((t) => t.stop());
      setMedia(m);
      if (video.current) video.current.srcObject = stream;
    });
    return () => { dead = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [tries]);
  const hearing = useLevel(media.stream);
  const hasMic = !!media.stream?.getAudioTracks().length;
  const cam = !!media.stream?.getVideoTracks().length;
  const blocked = info.requireCamera && !isHost && !cam;

  return (
    <div className="center lobby">
      <form className="card lobby-card" onSubmit={(e) => { e.preventDefault(); if (!blocked) onJoin(bg); }}>
        <video ref={video} autoPlay playsInline muted className="mirror" />
        <div className="lobby-form">
          <h2>{info.title}</h2>
          <p>Hosted by {info.hostName}</p>
          <p className={hearing ? 'rule' : ''}>{!hasMic ? 'Microphone not connected' : hearing ? 'Microphone is picking up sound' : 'Say something to test your microphone'}</p>
          {info.requireCamera && <p className="rule">Your camera must stay on. Turning it off removes you, and the host must approve your return.</p>}
          {media.problem && <p role="alert">{media.problem} <button type="button" className="link" onClick={() => setTries(tries + 1)}>Retry</button></p>}
          {info.hasPassword && !isHost && <input type="password" placeholder="Meeting password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          <label>Background (applied when you join)
            <select value={bg} onChange={(e) => setBg(e.target.value)}>{BACKGROUNDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
          <button className="btn big" disabled={blocked}>Join meeting</button>
          <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
