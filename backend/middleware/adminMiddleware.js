const jwt = require('jsonwebtoken');
const { AdminUserRepository } = require('../models/AdminUser');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set (minimum 16 characters) in production.');
    }
    return 'dev_only_voting_jwt_secret_change_in_env';
  }
  return secret;
};

const requireAdmin = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Admin authentication token missing or invalid format.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.type !== 'admin' || !decoded.username) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Admin credentials required.',
      });
    }

    const admin = await AdminUserRepository.findByUsername(decoded.username);
    if (!admin || !admin.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Admin account is inactive or no longer authorized.',
      });
    }

    req.admin = {
      username: admin.username,
      fullName: admin.fullName,
      email: admin.email,
      role: admin.role,
    };
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Admin session expired or invalid. Please log in again.',
    });
  }
};

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.admin || !allowedRoles.includes(req.admin.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Requires role (${allowedRoles.join(' or ')}).`,
      });
    }
    next();
  };
};

module.exports = { requireAdmin, requireRole };
