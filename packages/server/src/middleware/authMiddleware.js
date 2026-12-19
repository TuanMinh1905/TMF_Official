import { verifyToken } from '../utils/authToken.js';

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({
      success: false,
      message: 'Chua dang nhap hoac phien dang nhap da het han',
    });
  }
  req.user = payload;
  return next();
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (payload) {
    req.user = payload;
  }
  return next();
}

