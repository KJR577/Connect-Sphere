import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

export default function Auth({ mode }) {
  const reg = mode === 'register';
  const nav = useNavigate();
  const loc = useLocation();
  const { login } = useAuth();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const gid = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  useEffect(() => {
    if (!gid) return;
    const render = () => {
      const google = window.google?.accounts?.id;
      const slot = document.getElementById('google');
      if (!google || !slot) return; // script not ready or blocked: email sign-in still works
      google.initialize({ client_id: gid, callback: async ({ credential }) => {
        try { const d = await api('/auth/google', { method: 'POST', body: { credential } }); login(d.token, d.user); nav(next); }
        catch (e) { setErr(e.message); }
      } });
      google.renderButton(slot, { theme: 'filled_black', size: 'large', width: 300 });
    };
    if (window.google?.accounts?.id) return render();
    let script = document.getElementById('gsi');
    if (!script) {
      script = Object.assign(document.createElement('script'), { id: 'gsi', src: 'https://accounts.google.com/gsi/client', async: true });
      document.head.appendChild(script);
    }
    script.addEventListener('load', render);
    return () => script.removeEventListener('load', render);
  }, [mode]);
  const [show, setShow] = useState(false);
  const strength = [/.{6}/, /.{10}/, /[A-Z]/, /\d/, /[^\w]/].filter((r) => r.test(f.password)).length;
  const next = new URLSearchParams(loc.search).get('next') || '/dashboard';
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (reg && f.password !== f.confirm) return setErr('Passwords do not match');
    setBusy(true);
    try {
      const d = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: f });
      login(d.token, d.user);
      nav(next);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div className="center">
      <form className="card auth" onSubmit={submit}>
        <div className="logo">◉ ConnectSphere</div>
        <h2>{reg ? 'Create your account' : 'Welcome back'}</h2>
        {err && <div className="error">{err}</div>}
        {[
          reg && ['name', 'Full name', User, 'text'],
          ['email', 'Email address', Mail, 'email'],
          ['password', 'Password (min 6 characters)', Lock, show ? 'text' : 'password'],
          reg && ['confirm', 'Confirm password', Lock, show ? 'text' : 'password'],
        ].filter(Boolean).map(([k, label, Icon, type]) => (
          <label className="field" key={k}>{label}
            <span><Icon size={17} /><input type={type} value={f[k]} onChange={set(k)} required minLength={k === 'password' ? 6 : undefined} />
              {k === 'password' && <button type="button" onClick={() => setShow(!show)} aria-label="Show or hide password">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
            </span>
            {reg && k === 'password' && <meter min="0" max="5" low="3" high="4" optimum="5" value={strength} aria-label="Password strength" />}
          </label>
        ))}
        <button className="btn big" disabled={busy}>{busy ? 'Please wait…' : reg ? 'Sign up' : 'Log in'}</button>
        <div id="google" />
        <p className="muted">
          {reg ? 'Already have an account? ' : 'New here? '}
          <Link to={reg ? '/login' : '/register'}>{reg ? 'Log in' : 'Create an account'}</Link>
        </p>
      </form>
    </div>
  );
}