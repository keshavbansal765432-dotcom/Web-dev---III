const EventEmitter = require('events');

/**
 * Application-wide event bus built on Node's EventEmitter.
 * Controllers emit events; listeners below react to them (decoupled logging / side effects).
 */
class AppEvents extends EventEmitter {}
const appEvents = new AppEvents();

const stamp = () => new Date().toISOString();

appEvents.on('user:registered', (user) => {
  console.log(`[event ${stamp()}] user:registered -> ${user.username} <${user.email}>`);
});

appEvents.on('user:login', (user) => {
  console.log(`[event ${stamp()}] user:login -> ${user.username}`);
});

appEvents.on('user:login_failed', (email) => {
  console.warn(`[event ${stamp()}] user:login_failed -> ${email}`);
});

appEvents.on('note:created', (note, user) => {
  console.log(`[event ${stamp()}] note:created -> "${note.title}" by ${user.username}`);
});

appEvents.on('note:updated', (note, user) => {
  console.log(`[event ${stamp()}] note:updated -> "${note.title}" by ${user.username}`);
});

appEvents.on('note:deleted', (noteId, user) => {
  console.log(`[event ${stamp()}] note:deleted -> ${noteId} by ${user.username}`);
});

appEvents.on('chat:message', (msg) => {
  console.log(`[event ${stamp()}] chat:message -> [${msg.room}] ${msg.username}`);
});

module.exports = appEvents;
