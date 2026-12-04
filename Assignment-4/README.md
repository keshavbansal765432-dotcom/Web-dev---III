# Lab 4 – Secure Connect and Communication Platform (Web Dev III, Unit 4)

Node.js + Express backend with JWT authentication, bcrypt password hashing, RBAC, a protected Notes API,
real-time chat (Socket.IO), an EventEmitter event bus, dotenv config, and MongoDB (Mongoose).

## Setup
```bash
npm install
cp .env.example .env      # then edit JWT_SECRET / MONGO_URI
npm start                 # http://localhost:5000
```
Requires a running MongoDB (default `mongodb://127.0.0.1:27017/secure_connect`) or an Atlas URI in `MONGO_URI`.

`npm test` runs an offline self-test (in-memory model stubs, no DB needed).
Open `http://localhost:5000` for a minimal browser chat client.

## Project structure
```
server.js            HTTP + Socket.IO bootstrap
app.js               Express app, middleware, error handling
config/db.js         MongoDB connection
models/              User, Note, Message
middleware/auth.js   authenticate (JWT) + authorize (RBAC)
routes/auth.js       signup / login / logout
routes/notes.js      Notes CRUD (owner-only) + admin /all
routes/protected.js  /api/profile, /api/admin/users (admin)
sockets/chat.js      JWT-authenticated real-time chat
events/appEvents.js  EventEmitter bus + listeners
```

## API
| Method | Route | Auth | Description |
|---|---|---|---|
| POST | /api/auth/signup | – | `{username,email,password}` → 201 `{message,id,username,email}` |
| POST | /api/auth/login | – | `{email,password}` → 200 `{message,token}` (also sets `token` cookie) |
| POST | /api/auth/logout | – | Clears cookie |
| GET | /api/profile | JWT | Current user |
| GET | /api/admin/users | JWT + admin | List users |
| PATCH | /api/admin/users/:id/role | JWT + admin | `{role: "user"|"admin"}` |
| POST | /api/notes | JWT | Create note `{title,content}` |
| GET | /api/notes | JWT | Your notes |
| GET | /api/notes/:id | JWT | One of your notes |
| PUT | /api/notes/:id | JWT | Update title/content |
| DELETE | /api/notes/:id | JWT | Delete |
| GET | /api/notes/all | JWT + admin | All users' notes |

Send the token as `Authorization: Bearer <token>` (or via the `token` cookie).
No token → `403 {"message":"No token provided"}`; bad/expired token → `401`.

**Admin role:** whoever signs up with the email in `ADMIN_EMAIL` (.env) becomes `admin`.

## Socket.IO events
Connect with `io(url, { auth: { token } })`. Server auto-joins room `general`.

| Client → server | Payload |
|---|---|
| `join_room` | `"roomName"` |
| `leave_room` | `"roomName"` |
| `chat_message` | `{ room, text }` |
| `typing` | `{ room }` |

Server → client: `joined`, `history`, `chat_message`, `system`, `typing`, `error_message`.

Server console matches the lab sheet:
```
User connected: sK92_xT31Qp
sK92_xT31Qp joined room general
[general] Aditi: Hey team, backend is ready
```

## EventEmitter
`events/appEvents.js` emits/listens for `user:registered`, `user:login`, `user:login_failed`,
`note:created`, `note:updated`, `note:deleted`, `chat:message`.

## Postman quick test
1. POST `/api/auth/signup` → 201
2. POST `/api/auth/login` → copy `token`
3. GET `/api/notes` without token → 403; with `Authorization: Bearer <token>` → 200
