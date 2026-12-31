const Y = require('yjs');
const bcrypt = require('bcryptjs');
const { Meeting, Message } = require('./models');
const { verify } = require('./middleware/auth');

const rooms = new Map(); // meetingId -> Map(socketId -> participant state)

const docs = new Map(); // meetingId -> Promise<Y.Doc> (shared code)
const getDoc = (id) => {
  if (!docs.has(id)) docs.set(id, Meeting.findOne({ meetingId: id }).then((m) => {
    const d = new Y.Doc();
    if (m?.code?.length) Y.applyUpdate(d, m.code);
    return d;
  }));
  return docs.get(id);
};
const timers = new Map();
const saveDoc = (id, d) => {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => Meeting.updateOne({ meetingId: id }, { code: Buffer.from(Y.encodeStateAsUpdate(d)) }).catch(console.error), 1000));
};

function setupSocket(io) {
  io.use(async (socket, next) => {
    try { socket.data.user = await verify(socket.handshake.auth?.token || ''); next(); }
    catch { next(new Error('Unauthorized')); }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const room = () => rooms.get(socket.data.meetingId);
    // Every in-meeting event passes through this guard: the socket must have joined a live room.
    const member = (fn) => (...a) => { if (socket.data.meetingId && room()) fn(...a); };
    const toOthers = (ev, payload) => socket.to(socket.data.meetingId).emit(ev, payload);

    const leave = () => {
      const id = socket.data.meetingId;
      if (!id) return;
      const r = rooms.get(id);
      socket.leave(id);
      socket.data.meetingId = null;
      if (r) {
        r.delete(socket.id);
        socket.to(id).emit('participant-left', { socketId: socket.id });
        if (!r.size) rooms.delete(id);
      }
    };

    socket.on('join-meeting', async ({ meetingId, password, camera } = {}, ack = () => {}) => {
      try {
        const m = await Meeting.findOne({ meetingId });
        if (!m || m.status === 'ended') return ack({ ok: false, message: 'Meeting not found or has ended' });
        const isHost = String(m.host) === String(user._id);
        if (m.hasPassword && !isHost && !(await bcrypt.compare(password || '', m.passwordHash)))
          return ack({ ok: false, message: 'Incorrect meeting password' });
        const uid = String(user._id);
        if (!isHost && m.removed.includes(uid)) {
          const hosts = [...(rooms.get(meetingId) || [])].filter(([, p]) => p.isHost).map(([s]) => s);
          if (!hosts.length) return ack({ ok: false, message: 'You were removed. The host must be in the meeting to let you back in.' });
          socket.data.asking = meetingId;
          io.to(hosts).emit('join-request', { socketId: socket.id, name: user.name });
          return ack({ ok: false, waiting: true, message: 'Waiting for the host to let you back in…' });
        }
        if (!isHost && m.requireCamera && !camera) return ack({ ok: false, message: 'Turn your camera on to join this meeting.' });
        leave();
        if (!rooms.has(meetingId)) rooms.set(meetingId, new Map());
        const r = rooms.get(meetingId);
        const peers = [...r].map(([socketId, p]) => ({ socketId, ...p }));
        const me = { userId: String(user._id), name: user.name, talk: 'common', side: null, video: !!camera, avatar: user.avatar, hand: false, isHost };
        r.set(socket.id, me);
        socket.join(meetingId);
        socket.data.meetingId = meetingId;
        if (m.status !== 'live') { m.status = 'live'; m.startedAt = new Date(); }
        if (!m.participants.some((p) => String(p.user) === String(user._id)))
          m.participants.push({ user: user._id, name: user.name });
        await m.save();
        const history = await Message.find({ meetingId }).sort('createdAt').limit(100).lean();
        ack({ ok: true, requireCamera: m.requireCamera, self: { socketId: socket.id, ...me }, peers, history });
        toOthers('participant-joined', { socketId: socket.id, ...me });
      } catch (e) { console.error(e); ack({ ok: false, message: 'Could not join meeting' }); }
    });

    // WebRTC signaling relay (offer / answer / ICE candidates), only between members of the same room
    socket.on('signal', member(({ to, data }) => {
      if (room().has(to)) io.to(to).emit('signal', { from: socket.id, data });
    }));

    socket.on('send-message', member(async ({ text }) => {
      const t = String(text || '').trim().slice(0, 2000);
      if (!t) return;
      const msg = await Message.create({ meetingId: socket.data.meetingId, user: user._id, name: user.name, text: t });
      io.to(socket.data.meetingId).emit('receive-message', msg.toObject());
    }));

    const state = (ev, key, fn) => socket.on(ev, member((v) => {
      const val = fn(v);
      room().get(socket.id)[key] = val;
      toOthers(ev, { socketId: socket.id, on: val });
    }));
    // One mic, one destination: 'common', 'side' (private call) or null (muted)
    const setState = (sid, changes) => {
      Object.assign(room().get(sid), changes);
      const { talk, side } = room().get(sid);
      io.to(socket.data.meetingId).emit('participant-state', { socketId: sid, talk, side });
    };
    const amHost = () => room().get(socket.id).isHost;
    socket.on('talk', member((t) => {
      if (t === null || t === 'common' || (t === 'side' && room().get(socket.id).side)) setState(socket.id, { talk: t });
    }));
    socket.on('side-start', member((ids) => {
      if (!amHost() || !Array.isArray(ids)) return;
      const side = `side-${Date.now()}`;
      ids.filter((i) => room().has(i)).forEach((i) => setState(i, { side, talk: 'side' }));
    }));
    socket.on('side-end', member(() => {
      if (!amHost()) return;
      for (const [sid, p] of room()) if (p.side) setState(sid, { side: null, talk: p.talk === 'side' ? null : p.talk });
    }));
    socket.on('mute-all', member(() => {
      if (!amHost()) return;
      for (const [sid, p] of room()) if (sid !== socket.id && p.talk === 'common') setState(sid, { talk: null });
    }));
    socket.on('code-join', member(async (ack) => {
      const d = await getDoc(socket.data.meetingId);
      if (typeof ack === 'function') ack(Buffer.from(Y.encodeStateAsUpdate(d)));
    }));
    socket.on('code-update', member(async (u) => {
      const id = socket.data.meetingId;
      try {
        const d = await getDoc(id);
        if (!Buffer.isBuffer(u) || u.length > 200000) return;
        Y.applyUpdate(d, u);
        socket.to(id).emit('code-update', u);
        saveDoc(id, d);
      } catch (e) { console.warn('code update', e.message); }
    }));
    // camera rule: 2 minute countdown, then removal (host exempt)
    const warn = (sid, on) => {
      const s = io.sockets.sockets.get(sid);
      if (!s) return;
      clearTimeout(s.data.camTimer);
      s.emit('camera-warning', on ? 120 : 0);
      if (on) s.data.camTimer = setTimeout(async () => {
        const id = s.data.meetingId;
        const p = rooms.get(id)?.get(sid);
        if (!p || p.video) return;
        try { await Meeting.updateOne({ meetingId: id }, { $addToSet: { removed: String(s.data.user._id) } }); } catch (e) { console.error(e); }
        s.emit('removed');
        rooms.get(id)?.delete(sid); s.leave(id); s.data.meetingId = null;
        io.to(id).emit('participant-left', { socketId: sid });
      }, 120000);
    };
    socket.on('toggle-video', member(async (on) => {
      const me = room().get(socket.id);
      me.video = !!on;
      toOthers('toggle-video', { socketId: socket.id, on: me.video });
      if (me.isHost) return;
      const required = await Meeting.exists({ meetingId: socket.data.meetingId, requireCamera: true }).catch(() => null);
      warn(socket.id, !!required && !me.video);
    }));
    socket.on('set-rules', member(async ({ requireCamera } = {}) => {
      const id = socket.data.meetingId;
      if (!room().get(socket.id).isHost) return;
      await Meeting.updateOne({ meetingId: id }, { requireCamera: !!requireCamera });
      io.to(id).emit('rules', { requireCamera: !!requireCamera });
      for (const [sid, p] of room() || []) if (!p.isHost) warn(sid, !!requireCamera && !p.video);
    }));
    socket.on('join-decision', member(async ({ socketId, accept } = {}) => {
      if (!room().get(socket.id).isHost) return;
      const s = io.sockets.sockets.get(socketId);
      if (!s || s.data.asking !== socket.data.meetingId) return;
      s.data.asking = null;
      if (accept) await Meeting.updateOne({ meetingId: socket.data.meetingId }, { $pull: { removed: String(s.data.user._id) } });
      s.emit('join-decision', { accept: !!accept });
    }));
    socket.on('raise-hand', member(() => { room().get(socket.id).hand = true; toOthers('raise-hand', { socketId: socket.id }); }));
    socket.on('lower-hand', member(() => { room().get(socket.id).hand = false; toOthers('lower-hand', { socketId: socket.id }); }));
    socket.on('screen-share-started', member(() => toOthers('screen-share-started', { socketId: socket.id })));
    socket.on('screen-share-stopped', member(() => toOthers('screen-share-stopped', { socketId: socket.id })));
    socket.on('typing', member(() => toOthers('typing', { socketId: socket.id, name: user.name })));
    socket.on('reaction', member((emoji) => {
      if (!['👍', '👏', '❤️', '😂', '🎉'].includes(emoji)) return;
      io.to(socket.data.meetingId).emit('reaction', { socketId: socket.id, name: user.name, emoji });
    }));

    socket.on('end-meeting', member(async () => {
      const id = socket.data.meetingId;
      if (!room().get(socket.id).isHost) return;
      await Meeting.updateOne({ meetingId: id }, { status: 'ended', endedAt: new Date() });
      io.to(id).emit('meeting-ended');
      rooms.delete(id);
    }));

    socket.on('leave-meeting', leave);
    socket.on('disconnect', leave);
  });
}

module.exports = { setupSocket };
