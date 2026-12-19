import User from '../models/User.js';
import { hashPassword, verifyPassword, signToken } from '../utils/authToken.js';

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    address: {
      city: user.address?.city || '',
      ward: user.address?.ward || '',
      address: user.address?.address || '',
    },
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function register(req, res, next) {
  try {
    const { name, email, password, phone } = req.body;
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    if (!cleanName || !cleanEmail) {
      return res.status(400).json({ success: false, message: 'Vui long nhap ho ten va email' });
    }
    if (cleanPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mat khau toi thieu 6 ky tu' });
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email nay da duoc dang ky' });
    }

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      passwordHash: hashPassword(cleanPassword),
      phone: String(phone || '').trim(),
    });

    const token = signToken({ userId: user._id.toString(), email: user.email, role: user.role });
    res.status(201).json({
      success: true,
      data: { user: sanitizeUser(user), token },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    const cleanPassword = String(req.body.password || '');

    if (!cleanEmail || !cleanPassword) {
      return res.status(400).json({ success: false, message: 'Vui long nhap email va mat khau' });
    }

    const user = await User.findOne({ email: cleanEmail });
    if (!user || !verifyPassword(cleanPassword, user.passwordHash)) {
      return res.status(401).json({ success: false, message: 'Email hoac mat khau khong dung' });
    }

    const token = signToken({ userId: user._id.toString(), email: user.email, role: user.role });
    res.json({
      success: true,
      data: { user: sanitizeUser(user), token },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Khong tim thay tai khoan' });
    }
    res.json({ success: true, data: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Khong tim thay tai khoan' });
    }

    if (req.body.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Ho ten khong duoc de trong' });
      }
      user.name = cleanName;
    }

    if (req.body.phone !== undefined) {
      user.phone = String(req.body.phone).trim();
    }

    if (req.body.address && typeof req.body.address === 'object') {
      user.address = {
        city: String(req.body.address.city || '').trim(),
        ward: String(req.body.address.ward || '').trim(),
        address: String(req.body.address.address || '').trim(),
      };
    }

    await user.save();
    res.json({ success: true, data: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

