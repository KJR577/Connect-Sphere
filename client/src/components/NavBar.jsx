import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { api } from '../api.js';

export default function NavBar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const start = async () => {
    try {
      const m = await api('/meetings', { method: 'POST', body: { title: `${user.name}'s meeting` } });
      nav(`/room/${m.meetingId}`);
    } catch (e) { alert(e.message); }
  };
  return (
    <nav className="nav">
      <Link className="logo" to="/dashboard">◉ ConnectSphere</Link>
      <div className="row links">
        <NavLink to="/dashboard">Home</NavLink><NavLink to="/history">My meetings</NavLink><NavLink to="/profile">Profile</NavLink>
      </div>
      <div className="row">
        <button className="btn small" onClick={start}>New meeting</button>
        <Link className="btn ghost small" to="/dashboard#join" onClick={() => setTimeout(() => document.getElementById('join')?.focus(), 100)}>Join</Link>
        {user.avatar ? <img className="pic" src={user.avatar} alt="" /> : null}
        <button className="btn ghost small" onClick={logout}>Log out</button>
      </div>
    </nav>
  );
}
