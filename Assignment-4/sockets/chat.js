const jwt = require('jsonwebtoken');
const Message = require('../models/Message');
const appEvents = require('../events/appEvents');
const { extractToken } = require('../middleware/auth');

const DEFAULT_ROOM = 'general';
const ROOM_RE = /^[\w-]{1,30}$/;

function initChat(io) {
  // Authenticate every socket connection with the JWT
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || extractToken(socket.handshake.headers);
    if (!token) return next(new Error('Authentication error: No token provided'));
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = { id: payload.id, username: payload.username, role: payload.role };
      next();
    } catch {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id} (${socket.user.username})`);

    const joinRoom = async (room = DEFAULT_ROOM) => {
      if (!ROOM_RE.test(room)) return socket.emit('error_message', 'Invalid room name');
      socket.join(room);
      console.log(`${socket.id} joined room ${room}`);
      socket.emit('joined', { room });
      socket.to(room).emit('system', { room, text: `${socket.user.username} joined ${room}` });

      // Send the last 20 messages as history
      const history = await Message.find({ room }).sort({ createdAt: -1 }).limit(20).lean();
      socket.emit('history', history.reverse());
    };

    socket.on('join_room', joinRoom);

    socket.on('leave_room', (room) => {
      socket.leave(room);
      console.log(`${socket.id} left room ${room}`);
      socket.to(room).emit('system', { room, text: `${socket.user.username} left ${room}` });
    });

    socket.on('chat_message', async ({ room = DEFAULT_ROOM, text } = {}) => {
      if (!text || !String(text).trim()) return;
      if (!socket.rooms.has(room)) return socket.emit('error_message', 'Join the room first');

      const saved = await Message.create({
        room,
        sender: socket.user.id,
        username: socket.user.username,
        text: String(text).slice(0, 1000),
      });
      const payload = {
        room,
        username: saved.username,
        text: saved.text,
        createdAt: saved.createdAt,
      };
      console.log(`[${room}] ${payload.username}: ${payload.text}`);
      appEvents.emit('chat:message', payload);
      io.to(room).emit('chat_message', payload);
    });

    socket.on('typing', ({ room = DEFAULT_ROOM } = {}) => {
      socket.to(room).emit('typing', { room, username: socket.user.username });
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id} (${socket.user.username})`);
    });

    // Auto-join the default room (matches expected output in the lab sheet)
    joinRoom(DEFAULT_ROOM);
  });
}

module.exports = initChat;
