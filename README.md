# ConnectSphere

Real-time video conferencing built with the MERN stack, WebRTC and Socket.IO.

## What this version includes

- Register, login, JWT auth, bcrypt-hashed passwords, profile update API
- Dashboard: start an instant meeting, schedule one, join by ID or link, search, copy link, end, delete
- Optional meeting passwords and unique meeting IDs (`abc-defg-hij`)
- Meeting room: multi-party WebRTC video and audio (peer-to-peer mesh), mute/camera toggle,
  screen sharing, raise hand, emoji reactions, participant list, live chat with saved history,
  host can end the meeting for everyone
- Authenticated Socket.IO (JWT handshake, room-membership checks on every event)
- Helmet, CORS, rate limiting, input validation, centralized error handling

## Not included yet (planned phases)

Email OTP verification and password reset, waiting room and co-hosts, whiteboard, polls,
file sharing, recording, AI transcription/summaries, admin dashboard, notifications, analytics.
Mesh WebRTC works well for roughly 2 to 6 people. For bigger meetings use an SFU such as LiveKit.

## Prerequisites

- Node.js 18 or newer
- MongoDB: either local (https://www.mongodb.com/try/download/community) or a free Atlas cluster

## Setup

### 1. Backend

```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `server/.env`:

| Variable | Meaning |
| --- | --- |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/connectsphere` for local MongoDB, or your Atlas connection string |
| `JWT_SECRET` | Any long random string |
| `CLIENT_URL` | `http://localhost:5173` |
| `PORT` | `5000` |

```bash
npm run dev      # or: npm start
```

You should see `MongoDB connected` and `ConnectSphere API running on http://localhost:5000`.

### 2. Frontend (new terminal)

```bash
cd client
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev
```

Open http://localhost:5173

## Try a video call

1. Register an account and click **Start now**.
2. Click **Copy invite link**, open it in a second browser or an incognito window.
3. Register a second account there, open the link, and join. Allow camera and microphone.

Camera and mic need `localhost` or HTTPS. To test from a phone on your Wi-Fi you must serve the app over HTTPS.

## Deployment

- Frontend: `npm run build` in `client`, deploy `dist` to Vercel or Netlify. Set `VITE_API_URL` to your backend URL.
- Backend: deploy `server` to Render, Railway or a VPS. Set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your frontend URL).
- Use HTTPS on both. For users behind strict NATs, add a TURN server to the `ICE` list in `client/src/pages/Room.jsx`.

## Structure

```
server/  index.js  models.js  socket.js  middleware/auth.js  routes/auth.js  routes/meetings.js
client/  src/App.jsx  AuthContext.jsx  api.js  styles.css  pages/{Landing,Auth,Dashboard,Room}.jsx  components/Tile.jsx
```
