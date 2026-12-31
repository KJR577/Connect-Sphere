import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import NavBar from '../components/NavBar.jsx';

export default function Profile() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const next = new URLSearchParams(useLocation().search).get('next');
  const [f, setF] = useState({ name: user.name, org: user.org || '', phone: user.phone || '', avatar: user.avatar || '' });
  const [msg, setMsg] = useState('');
  const pick = async (e) => {
    try {
      const img = await createImageBitmap(e.target.files[0]);
      const c = Object.assign(document.createElement('canvas'), { width: 160, height: 160 });
      const size = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 160, 160);
      setF((o) => ({ ...o, avatar: c.toDataURL('image/jpeg', 0.8) }));
    } catch { setMsg('Choose a picture file.'); }
  };
  const save = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/auth/me', { method: 'PUT', body: f });
      login(localStorage.getItem('cs_token'), d.user);
      setMsg('Saved');
      if (next) nav(next);
    } catch (e2) { setMsg(e2.message); }
  };
  return (
    <div className="dash">
      <NavBar />
      <main className="wrap">
        <form className="card auth profile-card" onSubmit={save}>
          <h2>Your profile</h2>
          {!user.complete && <p className="muted">Fill in your details before joining a meeting.</p>}
          {f.avatar && <img className="pic big" src={f.avatar} alt="Profile" />}
          <label>Profile picture<input type="file" accept="image/*" onChange={pick} /></label>
          {[['name', 'Name shown in meetings'], ['org', 'College or company'], ['phone', 'Phone number']].map(([k, label]) => (
            <label key={k}>{label}<input value={f[k]} required onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
          ))}
          <p className="muted">Email: {user.email}</p>
          {msg && <p role="status">{msg}</p>}
          <button className="btn">Save</button>
        </form>
      </main>
    </div>
  );
}
