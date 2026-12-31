import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import NavBar from '../components/NavBar.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [meetings, setMeetings] = useState([]);
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [password, setPassword] = useState('');
  const [when, setWhen] = useState('');
  const [joinId, setJoinId] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api(`/meetings?q=${encodeURIComponent(q)}`).then(setMeetings).catch((e) => setErr(e.message));
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const create = async (instant) => {
    setErr('');
    if (!instant && !title.trim()) return setErr('Enter a meeting title');
    setBusy(true);
    try {
      const m = await api('/meetings', {
        method: 'POST',
        body: { title: title.trim() || `${user.name}'s meeting`, password, scheduledFor: instant ? undefined : when || undefined },
      });
      if (instant) nav(`/room/${m.meetingId}`);
      else { setTitle(''); setPassword(''); setWhen(''); load(); }
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const join = (e) => {
    e.preventDefault();
    const id = joinId.trim().split('/').filter(Boolean).pop();
    if (id) nav(`/room/${id}`);
  };
  const act = async (m, kind) => {
    try {
      if (kind === 'delete') await api(`/meetings/${m.meetingId}`, { method: 'DELETE' });
      else await api(`/meetings/${m.meetingId}/end`, { method: 'POST' });
      load();
    } catch (e) { setErr(e.message); }
  };
  const copy = (m) => navigator.clipboard?.writeText(`${location.origin}/room/${m.meetingId}`);

  return (
    <div className="dash">
      <NavBar />
      <main className="wrap">
        <h1>Welcome, {user.name.split(' ')[0]}</h1>
        <p className="date">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {err && <div className="error" onClick={() => setErr('')}>{err}</div>}
        <div className="grid two">
          <div className="card">
            <h3>New meeting</h3>
            <input placeholder="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input placeholder="Password (optional)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="muted small">Schedule for (optional)</label>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => create(true)}>Start now</button>
              <button className="btn ghost" disabled={busy} onClick={() => create(false)}>Schedule</button>
            </div>
          </div>
          <form className="card" onSubmit={join}>
            <h3>Join a meeting</h3>
            <input id="join" placeholder="Meeting ID or link (e.g. abc-defg-hij)" value={joinId} onChange={(e) => setJoinId(e.target.value)} />
            <button className="btn">Join</button>
          </form>
        </div>
        <div className="row between">
          <h2>Your meetings</h2>
          <input className="search" placeholder="🔍 Search meetings…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="list">
          {meetings.length === 0 && <p className="muted">No meetings yet. Start one above.</p>}
          {meetings.map((m) => {
            const mine = String(m.host) === String(user.id);
            return (
              <div className="card item" key={m.meetingId}>
                <div>
                  <strong>{m.title}</strong> <span className={`pill ${m.status}`}>{m.status}</span> {m.hasPassword && <Lock size={14} color="#d4af37" />}
                  <div className="muted small">
                    {m.meetingId} · {m.scheduledFor ? `Scheduled ${new Date(m.scheduledFor).toLocaleString()}` : `Created ${new Date(m.createdAt).toLocaleString()}`}
                    {!mine && ` · Host: ${m.hostName}`}
                  </div>
                </div>
                <div className="row">
                  {m.status !== 'ended' && <button className="btn" onClick={() => nav(`/room/${m.meetingId}`)}>Join</button>}
                  <button className="btn ghost" onClick={() => copy(m)}>Copy link</button>
                  {mine && m.status !== 'ended' && <button className="btn ghost" onClick={() => act(m, 'end')}>End</button>}
                  {mine && <button className="btn danger" onClick={() => act(m, 'delete')}>Delete</button>}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
