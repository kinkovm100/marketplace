const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');

// Middleware: только для админов
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Доступ запрещён. Требуются права администратора.' });
  }
  next();
};

// ==================== ПОЛУЧИТЬ ВСЕХ ПОЛЬЗОВАТЕЛЕЙ ====================
router.get('/users', auth, adminOnly, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    console.error('Ошибка получения пользователей:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ПОЛЬЗОВАТЕЛЯ ====================
router.delete('/users/:id', auth, adminOnly, async (req, res) => {
  try {
    const { reason } = req.body;
    const userId = req.params.id;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    if (user.role === 'admin') {
      return res.status(400).json({ message: 'Нельзя удалить администратора' });
    }

    // Нельзя удалить самого себя
    if (userId === req.userId) {
      return res.status(400).json({ message: 'Нельзя удалить самого себя' });
    }

    // Находим все товары пользователя
    const products = await Product.find({ seller: userId });
    const productNames = products.map(p => p.title);

    // Удаляем товары пользователя
    await Product.deleteMany({ seller: userId });

    // Удаляем пользователя
    await User.findByIdAndDelete(userId);

    res.json({
      message: `Пользователь "${user.username}" удалён`,
      reason: reason || 'Не указана',
      deletedProducts: productNames.length
    });
  } catch (error) {
    console.error('Ошибка удаления пользователя:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ИЗМЕНИТЬ РОЛЬ ПОЛЬЗОВАТЕЛЯ ====================
router.put('/users/:id/role', auth, adminOnly, async (req, res) => {
  try {
    const { role } = req.body;
    const userId = req.params.id;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Неверная роль. Допустимые значения: user, admin' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    // Нельзя понизить самого себя
    if (userId === req.userId && role === 'user') {
      return res.status(400).json({ message: 'Нельзя понизить самого себя' });
    }

    const oldRole = user.role;
    user.role = role;
    await user.save();

    res.json({
      message: `Роль пользователя "${user.username}" изменена с "${oldRole}" на "${role}"`,
      user: { id: user._id, username: user.username, role: user.role }
    });
  } catch (error) {
    console.error('Ошибка изменения роли:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОЛУЧИТЬ ВСЕ ТОВАРЫ ====================
router.get('/products', auth, adminOnly, async (req, res) => {
  try {
    const products = await Product.find()
      .populate('seller', 'username email')
      .sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    console.error('Ошибка получения товаров:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ТОВАР (с причиной) ====================
router.delete('/products/:id', auth, adminOnly, async (req, res) => {
  try {
    const { reason } = req.body;
    const productId = req.params.id;

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }

    // Записываем причину удаления в профиль владельца
    if (product.seller) {
      await User.findByIdAndUpdate(product.seller, {
        $push: {
          deletedItems: {
            type: 'product',
            itemId: productId,
            itemName: product.title,
            reason: reason || 'Нарушение правил маркетплейса',
            date: new Date()
          }
        }
      });
    }

    await Product.findByIdAndDelete(productId);

    res.json({
      message: 'Товар удалён',
      reason: reason || 'Не указана'
    });
  } catch (error) {
    console.error('Ошибка удаления товара:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОЛУЧИТЬ УДАЛЁННЫЕ ТОВАРЫ (для пользователя) ====================
router.get('/my-deleted-items', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('deletedItems');
    res.json(user.deletedItems || []);
  } catch (error) {
    console.error('Ошибка получения удалённых товаров:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;