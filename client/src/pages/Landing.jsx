import { Link } from 'react-router-dom';
import { Video, MonitorUp, MessageSquare, Hand, ShieldCheck, History } from 'lucide-react';
import { useAuth } from '../AuthContext.jsx';

const features = [
  [Video, 'HD video & audio', 'Peer-to-peer WebRTC calls with mic and camera controls.'],
  [MonitorUp, 'Screen sharing', 'Present your screen to everyone in one click.'],
  [MessageSquare, 'Live chat', 'Real-time meeting chat with saved history.'],
  [Hand, 'Reactions & hand raise', 'Stay engaged without interrupting.'],
  [ShieldCheck, 'Secure meetings', 'JWT login, hashed passwords and optional meeting passwords.'],
  [History, 'Meeting history', 'Find and rejoin your meetings from the dashboard.'],
];

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="landing">
      <nav className="nav">
        <div className="logo">◉ ConnectSphere</div>
        <div className="row">
          {user ? <Link className="btn" to="/dashboard">Dashboard</Link> : (
            <>
              <Link className="btn ghost" to="/login">Log in</Link>
              <Link className="btn" to="/register">Get started</Link>
            </>
          )}
        </div>
      </nav>
      <header className="hero">
        <h1>Meet, talk and collaborate <span className="grad">in real time</span></h1>
        <p>ConnectSphere is a real-time video conferencing platform built with the MERN stack, WebRTC and Socket.IO.</p>
        <Link className="btn big" to={user ? '/dashboard' : '/register'}>Start a meeting</Link>
      </header>
      <section className="grid features">
        {features.map(([Icon, t, d]) => (
          <div className="card" key={t}><div className="ico"><Icon size={22} /></div><h3>{t}</h3><p>{d}</p></div>
        ))}
      </section>
      <footer className="foot">© {new Date().getFullYear()} ConnectSphere</footer>
    </div>
  );
}
