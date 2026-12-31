import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import Files from './Files.jsx';
import Board from './Board.jsx';

export default function Workspace({ socket }) {
  const [doc, setDoc] = useState(null);
  const box = useRef(null);
  const [tab, setTab] = useState('code');
  useEffect(() => {
    const d = new Y.Doc();
    const apply = (u) => Y.applyUpdate(d, new Uint8Array(u), 'remote');
    d.on('update', (u, origin) => origin !== 'remote' && socket.emit('code-update', u));
    socket.on('code-update', apply);
    socket.emit('code-join', (u) => { apply(u); setDoc(d); });
    return () => { socket.off('code-update', apply); d.destroy(); };
  }, [socket]);
  return (
    <section className="workspace" ref={box}>
      <div className="tools">
        <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen?.())}>⛶ Full screen</button>
        {['code', 'draw'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'code' ? 'Coding' : 'Drawing'}</button>)}
      </div>
      {!doc ? <p>Loading…</p> : tab === 'code' ? <Files doc={doc} /> : <Board doc={doc} />}
    </section>
  );
}
