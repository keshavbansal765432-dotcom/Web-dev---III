require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const connectDB = require('./config/db');
const initChat = require('./sockets/chat');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET missing. Copy .env.example to .env and set it.');
  process.exit(1);
}

const PORT = process.env.PORT || 5000;

async function start(mongoUri = process.env.MONGO_URI, port = PORT) {
  await connectDB(mongoUri);
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });
  initChat(io);
  await new Promise((resolve) =>
    server.listen(port, () => {
      console.log(`[server] listening on http://localhost:${server.address().port}`);
      resolve();
    })
  );
  return { server, io };
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = { start };
