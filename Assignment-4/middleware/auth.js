const jwt = require('jsonwebtoken');

/** Read the token from the Authorization header ("Bearer x") or a "token" cookie. */
function extractToken(headers = {}) {
  const auth = headers.authorization || headers.Authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();

  const cookieHeader = headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === 'token') return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

/** Protects a route: requires a valid JWT. Attaches req.user = { id, role, username }. */
function authenticate(req, res, next) {
  const token = extractToken(req.headers);
  if (!token) return res.status(403).json({ message: 'No token provided' });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role, username: payload.username };
    next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return res.status(401).json({ message });
  }
}

/** Role-based access control: authorize('admin') etc. Use after authenticate. */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient role' });
    }
    next();
  };
}

module.exports = { authenticate, authorize, extractToken };
