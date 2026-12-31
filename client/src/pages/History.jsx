import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import NavBar from '../components/NavBar.jsx';

export default function History() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/meetings?attended=1').then(setList).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="dash">
      <NavBar />
      <main className="wrap">
        <h1>Meetings you attended</h1>
        {err && <div className="error">{err}</div>}
        {list?.length === 0 && <p className="muted">You haven't joined a meeting yet.</p>}
        <div className="list">
          {list?.map((m) => (
            <div className="card item" key={m.meetingId}>
              <div><strong>{m.title}</strong> <span className={`pill ${m.status}`}>{m.status}</span>
                <div className="muted small">{m.meetingId} · {new Date(m.createdAt).toLocaleString()} · Host: {m.hostName}</div></div>
              {m.status !== 'ended' && <Link className="btn" to={`/room/${m.meetingId}`}>Join</Link>}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
