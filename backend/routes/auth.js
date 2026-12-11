const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendVerificationCode, generateCode } = require('../utils/email');
const { auth } = require('../middleware/auth');

// ==================== РЕГИСТРАЦИЯ (ШАГ 1: отправка кода) ====================
router.post('/register', async (req, res) => {
  try {
    const { username, email, phone, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: 'Заполните все обязательные поля' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Пароль должен быть не менее 6 символов' });
    }

    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ message: 'Пользователь с таким email или именем уже существует' });
    }

    // Генерируем код
    const code = generateCode();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 минут

    // Создаём пользователя (но неактивного)
    const user = new User({
      username,
      email,
      phone: phone || '',
      password,
      role: 'user',
      isVerified: false,
      verificationCode: code,
      verificationExpires: expires
    });

    await user.save();

    // Отправляем код на email
    try {
      await sendVerificationCode(email, code);
    } catch (emailError) {
      console.error('❌ Ошибка отправки email:', emailError.message);
      // Удаляем пользователя, если код не отправился
      await User.findByIdAndDelete(user._id);
      return res.status(500).json({ message: 'Не удалось отправить код на email. Проверьте настройки SMTP.' });
    }

    res.status(201).json({
      message: 'Код подтверждения отправлен на email',
      userId: user._id
    });
  } catch (error) {
    console.error('Ошибка регистрации:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОДТВЕРЖДЕНИЕ КОДА (ШАГ 2) ====================
router.post('/verify', async (req, res) => {
  try {
    const { userId, code } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Пользователь уже подтверждён' });
    }

    if (user.verificationCode !== code) {
      return res.status(400).json({ message: 'Неверный код' });
    }

    if (user.verificationExpires < new Date()) {
      return res.status(400).json({ message: 'Код истёк. Зарегистрируйтесь заново' });
    }

    // Подтверждаем
    user.isVerified = true;
    user.verificationCode = null;
    user.verificationExpires = null;
    await user.save();

    // Генерируем токен
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: '7d'
    });

    res.json({
      message: 'Регистрация завершена!',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Ошибка верификации:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОВТОРНАЯ ОТПРАВКА КОДА ====================
router.post('/resend-code', async (req, res) => {
  try {
    const { userId } = req.body;
    const user = await User.findById(userId);
    
    if (!user || user.isVerified) {
      return res.status(400).json({ message: 'Пользователь не найден или уже подтверждён' });
    }

    const code = generateCode();
    user.verificationCode = code;
    user.verificationExpires = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    await sendVerificationCode(user.email, code);
    res.json({ message: 'Код отправлен повторно' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ВХОД ====================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }

    if (!user.isVerified) {
      return res.status(403).json({ message: 'Email не подтверждён. Зарегистрируйтесь заново' });
    }

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: '7d'
    });

    res.json({
      message: 'Вход успешен',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Ошибка входа:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОЛУЧИТЬ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ (полный профиль) ====================
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password -verificationCode -verificationExpires');
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОБНОВИТЬ ПРОФИЛЬ ====================
router.put('/profile', auth, async (req, res) => {
  try {
    const { username, phone } = req.body;
    
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    
    if (username) user.username = username;
    if (phone !== undefined) user.phone = phone;
    
    await user.save();
    
    res.json({
      message: 'Профиль обновлён',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Ошибка обновления профиля:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СМЕНА ПАРОЛЯ ====================
router.post('/change-password', auth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    
    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: 'Заполните все поля' });
    }
    
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Пароль должен быть не менее 6 символов' });
    }
    
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }
    
    const isMatch = await user.comparePassword(oldPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Неверный текущий пароль' });
    }
    
    user.password = newPassword;
    await user.save();
    
    res.json({ message: 'Пароль изменён' });
  } catch (error) {
    console.error('Ошибка смены пароля:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СМЕНА EMAIL (ШАГ 1: отправка кода на НОВЫЙ email) ====================
router.post('/change-email-request', auth, async (req, res) => {
  try {
    const { newEmail, password } = req.body;
    
    if (!newEmail || !password) {
      return res.status(400).json({ message: 'Введите email и пароль' });
    }
    
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
    
    // Проверяем пароль
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Неверный пароль' });
    }
    
    // Проверяем, не занят ли email
    const existing = await User.findOne({ email: newEmail });
    if (existing) {
      return res.status(400).json({ message: 'Этот email уже используется' });
    }
    
    // Генерируем код
    const code = generateCode();
    const expires = new Date(Date.now() + 10 * 60 * 1000);
    
    // Сохраняем во временные поля
    user.pendingEmail = newEmail;
    user.verificationCode = code;
    user.verificationExpires = expires;
    await user.save();
    
    // Отправляем код на НОВЫЙ email
    try {
      await sendVerificationCode(newEmail, code);
    } catch (emailError) {
      user.pendingEmail = null;
      user.verificationCode = null;
      user.verificationExpires = null;
      await user.save();
      return res.status(500).json({ message: 'Не удалось отправить код' });
    }
    
    res.json({ message: 'Код отправлен на новый email' });
  } catch (error) {
    console.error('Ошибка смены email:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОДТВЕРЖДЕНИЕ НОВОГО EMAIL ====================
router.post('/verify-new-email', auth, async (req, res) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.userId);
    
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
    if (!user.pendingEmail) return res.status(400).json({ message: 'Нет запроса на смену email' });
    if (user.verificationCode !== code) return res.status(400).json({ message: 'Неверный код' });
    if (user.verificationExpires < new Date()) return res.status(400).json({ message: 'Код истёк' });
    
    // Меняем email
    user.email = user.pendingEmail;
    user.pendingEmail = null;
    user.verificationCode = null;
    user.verificationExpires = null;
    user.isVerified = true;
    await user.save();
    
    res.json({ 
      message: 'Email изменён!',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СМЕНА ТЕЛЕФОНА (ШАГ 1: отправка кода на email) ====================
router.post('/change-phone-request', auth, async (req, res) => {
  try {
    const { newPhone } = req.body;
    
    if (!newPhone) {
      return res.status(400).json({ message: 'Введите номер телефона' });
    }
    
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
    
    const code = generateCode();
    const expires = new Date(Date.now() + 10 * 60 * 1000);
    
    user.pendingPhone = newPhone;
    user.verificationCode = code;
    user.verificationExpires = expires;
    await user.save();
    
    // Отправляем код на ТЕКУЩИЙ email
    try {
      await sendVerificationCode(user.email, code);
    } catch (emailError) {
      user.pendingPhone = null;
      user.verificationCode = null;
      user.verificationExpires = null;
      await user.save();
      return res.status(500).json({ message: 'Не удалось отправить код' });
    }
    
    res.json({ message: 'Код отправлен на ваш email' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОДТВЕРЖДЕНИЕ НОВОГО ТЕЛЕФОНА ====================
router.post('/verify-new-phone', auth, async (req, res) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.userId);
    
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
    if (!user.pendingPhone) return res.status(400).json({ message: 'Нет запроса на смену телефона' });
    if (user.verificationCode !== code) return res.status(400).json({ message: 'Неверный код' });
    if (user.verificationExpires < new Date()) return res.status(400).json({ message: 'Код истёк' });
    
    user.phone = user.pendingPhone;
    user.pendingPhone = null;
    user.verificationCode = null;
    user.verificationExpires = null;
    await user.save();
    
    res.json({ 
      message: 'Телефон изменён!',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;