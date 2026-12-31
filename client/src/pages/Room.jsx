import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api, API } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Lobby from '../components/Lobby.jsx';
import { getMedia, mediaProblem } from '../media.js';
import { BACKGROUNDS, createBackground } from '../background.js';
import '../premium.css';
import Workspace from '../components/Workspace.jsx';
import { Mic, MicOff, Video, VideoOff, MonitorUp, Hand, PenTool, PictureInPicture2, Smile, PhoneOff, Power, Maximize, Link2, AppWindow, Monitor, Globe } from 'lucide-react';
import Tile from '../components/Tile.jsx';

// STUN is enough on most networks. For production add a TURN server here.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const EMOJIS = ['👍', '👏', '❤️', '😂', '🎉'];

export default function Room() {
  const { id } = useParams();
  const nav = useNavigate();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [password, setPassword] = useState('');
  const [joined, setJoined] = useState(false);
  const [startBg, setStartBg] = useState('none');
  const { user } = useAuth();

  useEffect(() => { api(`/meetings/${id}`).then(setInfo).catch((e) => setErr(e.message)); }, [id]);

  if (err) return <div className="center"><div className="card auth"><h2>{err}</h2><button className="btn" onClick={() => nav('/dashboard')}>Back to dashboard</button></div></div>;
  if (!info) return <div className="center">Loading…</div>;
  if (!joined)
    return <Lobby info={info} isHost={String(info.host) === String(user._id || user.id)} password={password} setPassword={setPassword}
      onJoin={(bg) => { setStartBg(bg); setJoined(true); }} onCancel={() => nav('/dashboard')} />;
  return <Meeting id={id} password={password} info={info} startBg={startBg} onExit={() => nav('/dashboard')} />;
}

function Meeting({ id, password, info, startBg, onExit }) {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const pcs = useRef({});
  const local = useRef(null);
  const screenRef = useRef(null);
  const [peers, setPeers] = useState({});
  const [self, setSelf] = useState(null);
  const [view, setView] = useState(null); // stream shown in the local tile
  const [talk, setTalk] = useState('common');
  const [side, setSide] = useState(null);
  const [open, setOpen] = useState('common');
  const [picked, setPicked] = useState([]);
  const [code, setCode] = useState(false);
  const route = useRef({ talk: 'common', side: null, peers: {} });
  route.current = { talk, side, peers };
  const sendAudio = (sid, pc) => {
    const { talk, side, peers } = route.current;
    const ok = talk === 'common' || (talk === 'side' && peers[sid]?.side === side);
    const track = local.current?.getAudioTracks()[0];
    pc.getTransceivers().forEach((t) => {
      if (t.receiver.track.kind === 'audio' && t.direction !== 'recvonly') t.sender.replaceTrack(ok ? track || null : null).catch(() => {});
    });
  };
  useEffect(() => { Object.entries(pcs.current).forEach(([sid, pc]) => sendAudio(sid, pc)); }, [talk, side, peers]);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [hand, setHand] = useState(false);
  const [panel, setPanel] = useState('chat');
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState('');
  const [reactions, setReactions] = useState([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const rejoin = useRef(() => {});
  const chatEnd = useRef(null);
  const bgRef = useRef(null);
  const bgBusy = useRef(false);
  const [bg, setBg] = useState('none');
  const [mustCam, setMustCam] = useState(info.requireCamera);
  const [waiting, setWaiting] = useState('');
  const [requests, setRequests] = useState([]);
  const [shareAsk, setShareAsk] = useState(false);
  const [invite, setInvite] = useState(true);
  const [countdown, setCountdown] = useState(0);
  useEffect(() => { if (countdown > 0) { const t = setTimeout(() => setCountdown(countdown - 1), 1000); return () => clearTimeout(t); } }, [countdown]);
  // prefer the negotiated transceiver, so media goes to the line the other side knows
  const tx = (pc, kind) => { const all = pc.getTransceivers().filter((t) => t.receiver.track.kind === kind); return all.find((t) => t.mid !== null) || all[0]; };

  const patch = (sid, p) => setPeers((o) => ({ ...o, [sid]: { ...(o[sid] || {}), ...p } }));
  const emit = (ev, data) => socketRef.current?.emit(ev, data);

  const createPc = (sid) => {
    if (pcs.current[sid]) return pcs.current[sid];
    const pc = new RTCPeerConnection(ICE);
    pcs.current[sid] = pc;
    const s = local.current;
    ['audio', 'video'].forEach((kind) => {
      const t = s?.getTracks().find((x) => x.kind === kind);
      if (t) pc.addTrack(t, s); else pc.addTransceiver(kind, { direction: 'recvonly' });
    });
    sendAudio(sid, pc);
    const shown = screenRef.current?.getVideoTracks()[0] || bgRef.current?.track;
    if (shown) pc.getTransceivers().forEach((t) => { if (t.receiver.track.kind === 'video' && t.direction !== 'recvonly') t.sender.replaceTrack(shown); });
    pc.onicecandidate = (e) => e.candidate && emit('signal', { to: sid, data: { candidate: e.candidate } });
    pc.ontrack = (e) => patch(sid, { stream: e.streams[0] });
    return pc;
  };

  const call = async (sid) => {
    const pc = createPc(sid);
    await pc.setLocalDescription(await pc.createOffer());
    emit('signal', { to: sid, data: { sdp: pc.localDescription } });
  };

  const onSignal = ({ from, data }) => {
    const pc = createPc(from);
    // process signals for one peer strictly in order
    pc.queue = (pc.queue || Promise.resolve()).then(async () => {
      try {
        if (data.sdp) {
          await pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') {
            await pc.setLocalDescription(await pc.createAnswer());
            emit('signal', { to: from, data: { sdp: pc.localDescription } });
          }
        } else if (data.candidate) await pc.addIceCandidate(data.candidate);
      } catch (e) { console.warn('signal error', e); }
    });
  };

  const closePeer = (sid) => {
    pcs.current[sid]?.close();
    delete pcs.current[sid];
    setPeers((o) => { const n = { ...o }; delete n[sid]; return n; });
  };

  const addReaction = (r) => {
    const key = Math.random();
    setReactions((o) => [...o, { ...r, key }]);
    setTimeout(() => setReactions((o) => o.filter((x) => x.key !== key)), 3000);
  };

  useEffect(() => {
    let dead = false;
    let sock;
    (async () => {
      const { stream, problem } = await getMedia();
      if (dead) { stream?.getTracks().forEach((t) => t.stop()); return; }
      local.current = stream;
      setView(stream);
      if (!stream?.getVideoTracks().length) setCam(false);
      if (!stream?.getAudioTracks().length) { setTalk(null); route.current.talk = null; }
      if (problem) setError(problem);
      if (startBg !== 'none') await changeBg(startBg);
      if (dead) return;

      sock = io(API, { auth: { token: localStorage.getItem('cs_token') } });
      socketRef.current = sock;
      sock.on('connect_error', (e) => setError(`Connection error: ${e.message}`));
      sock.on('disconnect', () => setError('Connection lost. Leave and rejoin the meeting.'));
      const join = () =>
        sock.emit('join-meeting', { meetingId: id, password, camera: !!local.current?.getVideoTracks()[0]?.enabled }, (res) => {
          if (res.waiting) return setWaiting(res.message);
          if (!res.ok) return setWaiting(res.message);
          setWaiting('');
          setMustCam(res.requireCamera);
          setSelf(res.self);
          setMsgs(res.history);
          if (!local.current?.getAudioTracks().length) sock.emit('talk', null);
          res.peers.forEach((p) => { patch(p.socketId, p); call(p.socketId); });
        });
      sock.once('connect', join);
      // a camera that is unplugged or revoked also counts as off
      local.current?.getVideoTracks().forEach((t) => { t.onended = () => { setCam(false); sock.emit('toggle-video', false); }; });
      sock.on('rules', ({ requireCamera }) => setMustCam(requireCamera));
      sock.on('join-request', (r) => setRequests((o) => [...o.filter((x) => x.name !== r.name), r]));
      sock.on('removed', () => {
        Object.values(pcs.current).forEach((pc) => pc.close());
        pcs.current = {};
        setPeers({}); setSelf(null); setSide(null); setOpen('common'); setTalk('common'); setCode(false); setHand(false);
        screenRef.current?.getTracks().forEach((t) => t.stop());
        screenRef.current = null; setSharing(false);
        setCountdown(0); setWaiting('removed');
      });
      sock.on('join-decision', ({ accept }) => (accept ? join() : setWaiting('The host declined your request.')));
      sock.on('camera-warning', setCountdown);
      rejoin.current = async () => { if (await enableCam()) join(); };
      const unused = () => {
        const t = local.current?.getVideoTracks()[0];
        if (!t || t.readyState === 'ended') return setError('No working camera. Leave and join again.');
        t.enabled = true; setCam(true);
        if (bgRef.current) { bgRef.current.track.enabled = true; }
        setView(bgRef.current ? new MediaStream([bgRef.current.track]) : local.current);
        join();
      };
      sock.on('participant-joined', (p) => patch(p.socketId, p));
      sock.on('participant-left', ({ socketId }) => closePeer(socketId));
      sock.on('signal', onSignal);
      sock.on('receive-message', (m) => setMsgs((o) => [...o, m]));
      let mySide = null;
      sock.on('participant-state', ({ socketId, talk, side }) => {
        if (socketId !== sock.id) return patch(socketId, { talk, side });
        setTalk(talk); setSide(side);
        if (side !== mySide) { mySide = side; setOpen(side ? 'side' : 'common'); }
      });
      sock.on('toggle-video', ({ socketId, on }) => patch(socketId, { video: on }));
      sock.on('raise-hand', ({ socketId }) => patch(socketId, { hand: true }));
      sock.on('lower-hand', ({ socketId }) => patch(socketId, { hand: false }));
      sock.on('screen-share-started', ({ socketId }) => patch(socketId, { sharing: true }));
      sock.on('screen-share-stopped', ({ socketId }) => patch(socketId, { sharing: false }));
      sock.on('reaction', addReaction);
      sock.on('typing', ({ name }) => { setTyping(`${name} is typing…`); setTimeout(() => setTyping(''), 1500); });
      sock.on('meeting-ended', () => { alert('The meeting has ended.'); onExit(); });
    })();
    return () => {
      dead = true;
      sock?.emit('leave-meeting');
      sock?.disconnect();
      Object.values(pcs.current).forEach((pc) => pc.close());
      pcs.current = {};
      local.current?.getTracks().forEach((t) => t.stop());
      screenRef.current?.getTracks().forEach((t) => t.stop());
      bgRef.current?.stop();
      bgRef.current = null;
    };
    // eslint-disable-next-line
  }, []);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const enableMic = async () => {
    try {
      const track = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })).getAudioTracks()[0];
      const s = local.current || (local.current = new MediaStream());
      s.getAudioTracks().forEach((t) => s.removeTrack(t));
      s.addTrack(track);
      for (const [sid, pc] of Object.entries(pcs.current)) {
        const t = tx(pc, 'audio');
        t.direction = 'sendrecv';
        t.sender.setStreams?.(s);
        await t.sender.replaceTrack(track);
        await call(sid);
      }
      setError('');
      emit('talk', open);
    } catch (e) { setError(mediaProblem(e)); }
  };

  const enableCam = async () => {
    try {
      const track = (await navigator.mediaDevices.getUserMedia({ video: true })).getVideoTracks()[0];
      const s = local.current || (local.current = new MediaStream());
      s.getVideoTracks().forEach((t) => { t.stop(); s.removeTrack(t); });
      s.addTrack(track);
      track.onended = () => { setCam(false); emit('toggle-video', false); };
      for (const [sid, pc] of Object.entries(pcs.current)) {
        const t = tx(pc, 'video');
        t.direction = 'sendrecv';
        t.sender.setStreams?.(s);
        if (!screenRef.current) await t.sender.replaceTrack(track);
        await call(sid);
      }
      if (!screenRef.current) setView(new MediaStream(s.getTracks()));
      setCam(true); setError(''); setCountdown(0);
      emit('toggle-video', true);
      return true;
    } catch (e) { setError(mediaProblem(e)); return false; }
  };
  // stop (not just disable) the track, so the camera and its light really turn off
  const disableCam = async () => {
    bgRef.current?.stop(); bgRef.current = null; setBg('none');
    local.current?.getVideoTracks().forEach((t) => { t.onended = null; t.stop(); local.current.removeTrack(t); });
    if (!screenRef.current) { await replaceVideo(null); setView(null); }
    setCam(false);
    emit('toggle-video', false);
  };

  const toggle = (kind) => {
    if (kind === 'video') return cam ? disableCam() : enableCam();
    if (kind === 'audio' && local.current?.getAudioTracks()[0]?.readyState !== 'live') return enableMic();
    const t = (kind === 'audio' ? local.current?.getAudioTracks() : local.current?.getVideoTracks())?.[0];
    if (!t) return setError(`No ${kind === 'audio' ? 'microphone' : 'camera'} available`);
    if (kind === 'audio') return emit('talk', talk === open ? null : open);
    t.enabled = !t.enabled;
    if (bgRef.current) bgRef.current.track.enabled = t.enabled;
    setCam(t.enabled);
    emit('toggle-video', t.enabled);
  };
  const popOut = async () => {
    const v = [...document.querySelectorAll('.tile video')].find((x) => x.style.display !== 'none' && x.videoWidth && !x.muted)
      || [...document.querySelectorAll('.tile video')].find((x) => x.videoWidth);
    try { await v.requestPictureInPicture(); } catch { setError('Pop-out needs a visible video and a browser that supports picture-in-picture.'); }
  };
  const mic = talk === open;

  const replaceVideo = (track) =>
    Promise.all(Object.values(pcs.current).map((pc) => pc.getTransceivers().find((t) => t.receiver.track.kind === 'video' && t.direction !== 'recvonly')?.sender.replaceTrack(track)));

  async function changeBg(mode) {
    const cameraTrack = local.current?.getVideoTracks()[0];
    if (!cameraTrack || bgBusy.current) return;
    bgBusy.current = true;
    try {
      if (mode === 'none') {
        const old = bgRef.current; bgRef.current = null;
        if (!screenRef.current) { await replaceVideo(cameraTrack); setView(local.current); }
        old?.stop();
      } else if (bgRef.current) bgRef.current.set(mode);
      else {
        const made = await createBackground(cameraTrack, mode);
        made.track.enabled = cameraTrack.enabled;
        bgRef.current = made;
        if (!screenRef.current) { await replaceVideo(made.track); setView(new MediaStream([made.track])); }
      }
      setBg(mode);
    } catch (e) { console.warn(e); setError('Background effect could not load. Check your internet connection.'); }
    finally { bgBusy.current = false; }
  }

  const stopShare = async () => {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    await replaceVideo(bgRef.current?.track || local.current?.getVideoTracks()[0] || null);
    setView(bgRef.current ? new MediaStream([bgRef.current.track]) : local.current);
    setSharing(false);
    emit('screen-share-stopped');
  };

  const startShare = async (displaySurface) => {
    setShareAsk(false);
    try {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface } });
      const t = d.getVideoTracks()[0];
      screenRef.current = d;
      await replaceVideo(t);
      t.onended = stopShare;
      setView(new MediaStream([t]));
      setSharing(true);
      emit('screen-share-started');
    } catch { /* user cancelled */ }
  };

  const toggleHand = () => { emit(hand ? 'lower-hand' : 'raise-hand'); setHand(!hand); };
  const send = (e) => { e.preventDefault(); if (text.trim()) { emit('send-message', { text }); setText(''); } };
  const copyLink = () => { navigator.clipboard?.writeText(`${location.origin}/room/${id}`); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const react = (emoji) => emit('reaction', emoji);
  const peerList = Object.entries(peers);

  if (waiting) return (
    <div className="center lobby">
      <div className="card auth">
        <h2>{waiting === 'removed' ? 'You were removed because your camera was off' : waiting}</h2>
        {waiting === 'removed' && <button className="btn big" onClick={() => rejoin.current()}>Turn camera on and ask to rejoin</button>}
        <button className="btn ghost" onClick={onExit}>Back to dashboard</button>
      </div>
    </div>
  );

  return (
    <div className="room">
      {requests.length > 0 && (
        <div className="requests" role="alert">
          {requests.map((r) => (
            <div key={r.socketId}>{r.name} wants to rejoin
              {[true, false].map((accept) => <button key={String(accept)} className="btn" onClick={() => { emit('join-decision', { socketId: r.socketId, accept }); setRequests((o) => o.filter((x) => x !== r)); }}>{accept ? 'Accept' : 'Decline'}</button>)}
            </div>
          ))}
        </div>
      )}
      {countdown > 0 && (
        <div className="modal"><div className="card share" role="alertdialog">
          <h3>Turn on your camera</h3>
          <p className="count">{Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}</p>
          <p>The host requires cameras. You will be removed when the time runs out.</p>
          <button className="btn big" onClick={enableCam}>Turn camera on</button>
          {error && <p role="alert">{error}</p>}
        </div></div>
      )}
      {self && invite && (
        <div className="invite" role="dialog" aria-label="Invite people">
          <b>{info.title}</b>
          <span>{`${location.origin}/room/${id}`}</span>
          <button className="btn small" onClick={copyLink}>{copied ? 'Copied!' : 'Copy link'}</button>
          <button className="btn ghost small" onClick={() => setInvite(false)}>Close</button>
        </div>
      )}
      {error && <div className="error" onClick={() => setError('')}>{error}</div>}
      {side && (
        <div className="calls">
          {[['common', 'Common call'], ['side', 'Private call']].map(([k, label]) => (
            <button key={k} className={`${k} ${open === k ? 'on' : ''}`} onClick={() => setOpen(k)}>
              {label}: {talk === k ? 'mic on' : 'muted'}
            </button>
          ))}
          <span>You hear only the call that is open.</span>
        </div>
      )}
      <div className={`room-body ${code ? 'coding' : ''}`}>
        {code && self && <Workspace socket={socketRef.current} />}
        <div className="tiles">
          <Tile avatar={user.avatar} stream={view} name={user.name} local audio={mic} video={cam || sharing} hand={hand} sharing={sharing} />
          {peerList.map(([sid, p]) => (
            <Tile key={sid} avatar={p.avatar} stream={p.stream} name={p.name} hidden={open === 'side' && p.side !== side} silent={!(p.talk === open && (open === 'common' || p.side === side))} audio={p.talk === open} video={p.video !== false || p.sharing} hand={p.hand} sharing={p.sharing} />
          ))}
          <div className="reactions">{reactions.map((r) => <div key={r.key} className="reaction">{r.emoji} <small>{r.name}</small></div>)}</div>
        </div>
        <aside className="side">
          <div className="tabs">
            <button className={panel === 'chat' ? 'on' : ''} onClick={() => setPanel('chat')}>Chat</button>
            <button className={panel === 'people' ? 'on' : ''} onClick={() => setPanel('people')}>People ({peerList.length + 1})</button>
          </div>
          {panel === 'chat' ? (
            <>
              <div className="msgs">
                {msgs.map((m) => (
                  <div key={m._id} className="msg"><b>{m.name}</b> <small>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small><div>{m.text}</div></div>
                ))}
                <div ref={chatEnd} />
              </div>
              <div className="small muted typing">{typing}</div>
              <form className="row chat-form" onSubmit={send}>
                <input value={text} onChange={(e) => { setText(e.target.value); emit('typing'); }} placeholder="Send a message" maxLength={2000} />
                <button className="btn">Send</button>
              </form>
            </>
          ) : (
            <div className="msgs">
              <div className="msg">{user.name} (You) {!talk && '🔇'} {hand && '✋'} {self?.isHost && '· Host'}</div>
              {peerList.map(([sid, p]) => (
                <label className="msg person" key={sid}>
                  {self?.isHost && <input type="checkbox" checked={picked.includes(sid)} onChange={(e) => setPicked(e.target.checked ? [...picked, sid] : picked.filter((x) => x !== sid))} />}
                  <span>{p.name} {!p.talk && '🔇'} {p.hand && '✋'} {p.side && '(in private call)'} {p.isHost && '(host)'}</span>
                </label>
              ))}
              {self?.isHost && <label className="msg person"><input type="checkbox" checked={mustCam} onChange={(e) => emit('set-rules', { requireCamera: e.target.checked })} /> <span>Require camera on (turning it off removes the person)</span></label>}
              {self?.isHost && (
                <div className="host-tools">
                  <button className="btn" disabled={!picked.length} onClick={() => { emit('side-start', [self.socketId, ...picked]); setPicked([]); }}>Start private call with selected</button>
                  <button className="btn ghost" onClick={() => emit('side-end')}>End private calls</button>
                  <button className="btn ghost" onClick={() => emit('mute-all')}>Mute everyone</button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
      {shareAsk && (
        <div className="modal" onClick={() => setShareAsk(false)}>
          <div className="card share" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Share your screen">
            <h3>Share your screen</h3>
            <p className="muted">Choose what to present. Your browser then asks you to confirm.</p>
            <div className="choices">
              {[['browser', Globe, 'Browser tab'], ['window', AppWindow, 'App window'], ['monitor', Monitor, 'Entire screen']].map(([k, Icon, n]) => (
                <button key={k} onClick={() => startShare(k)}><Icon />{n}</button>
              ))}
            </div>
            <button className="btn ghost" onClick={() => setShareAsk(false)}>Cancel</button>
          </div>
        </div>
      )}
      <footer className="controls">
        {[
          [mic ? Mic : MicOff, `${mic ? 'Mute' : 'Unmute'}${side ? (open === 'side' ? ' private' : ' common') : ''}`, mic ? '' : 'off', () => toggle('audio')],
          [cam ? Video : VideoOff, cam ? (mustCam && !self?.isHost ? 'Stop video (2 minute limit)' : 'Stop video') : 'Start video', cam ? '' : 'off', () => toggle('video')],
          [MonitorUp, sharing ? 'Stop sharing' : 'Share screen', sharing ? 'on' : '', sharing ? stopShare : () => setShareAsk(true)],
          [Hand, hand ? 'Lower hand' : 'Raise hand', hand ? 'on' : '', toggleHand],
          [PenTool, 'Code and draw', code ? 'on' : '', () => setCode(!code)],
          [PictureInPicture2, 'Pop out', '', popOut],
        ].map(([Icon, tip, cls, fn], i) => <button key={i} className={`ctl round ${cls}`} data-tip={tip} aria-label={tip} onClick={fn}><Icon size={20} /></button>)}
        <button className="ctl round" data-tip="Invite link" aria-label="Invite link" onClick={() => setInvite(!invite)}><Link2 size={20} /></button>
        <button className="ctl round" data-tip="Full screen" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Maximize size={20} /></button>
        <details className="react">
          <summary className="ctl round" data-tip="Reactions" aria-label="Reactions"><Smile size={20} /></summary>
          <div className="emojis">{EMOJIS.map((e) => <button key={e} className="ctl emoji" onClick={() => react(e)}>{e}</button>)}</div>
        </details>
        <select className="ctl" value={bg} onChange={(e) => changeBg(e.target.value)} aria-label="Background">{BACKGROUNDS.map(([k, n]) => <option key={k} value={k}>Background: {n}</option>)}</select>
        <button className="ctl round danger" data-tip="Leave" aria-label="Leave" onClick={onExit}><PhoneOff size={20} /></button>
        {self?.isHost && <button className="ctl round danger" data-tip="End for all" aria-label="End for all" onClick={() => emit('end-meeting')}><Power size={20} /></button>}
      </footer>
    </div>
  );
}
