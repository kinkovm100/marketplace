const express = require('express');
const router = express.Router();
const CartItem = require('../models/Cart');
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');

console.log('✅ cart.js загружен');

// ==================== ПОЛУЧИТЬ КОРЗИНУ ====================
router.get('/', auth, async (req, res) => {
  try {
    const items = await CartItem.find({ user: req.userId })
      .populate('product')
      .sort({ createdAt: -1 });
    
    // Фильтруем товары, которые могли быть удалены
    const validItems = items.filter(i => i.product);
    
    res.json(validItems);
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ДОБАВИТЬ В КОРЗИНУ ====================
router.post('/', auth, async (req, res) => {
  try {
    const { productId, quantity = 1 } = req.body;
    
    if (!productId) {
      return res.status(400).json({ message: 'Нет ID товара' });
    }
    
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }
    
    // Проверяем, есть ли уже в корзине
    const existing = await CartItem.findOne({ 
      user: req.userId, 
      product: productId 
    });
    
    if (existing) {
      existing.quantity += quantity;
      await existing.save();
      return res.json({ 
        message: 'Количество обновлено', 
        item: existing,
        quantity: existing.quantity 
      });
    }
    
    // Создаём новую запись
    const item = new CartItem({
      user: req.userId,
      product: productId,
      quantity
    });
    await item.save();
    await item.populate('product');
    
    res.status(201).json({ message: 'Добавлено в корзину', item });
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОБНОВИТЬ КОЛИЧЕСТВО ====================
router.put('/:productId', auth, async (req, res) => {
  try {
    const { quantity } = req.body;
    
    if (!quantity || quantity < 1) {
      return res.status(400).json({ message: 'Неверное количество' });
    }
    
    const item = await CartItem.findOne({ 
      user: req.userId, 
      product: req.params.productId 
    });
    
    if (!item) {
      return res.status(404).json({ message: 'Товар не в корзине' });
    }
    
    item.quantity = quantity;
    await item.save();
    
    res.json({ message: 'Обновлено', item });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ИЗ КОРЗИНЫ ====================
router.delete('/:productId', auth, async (req, res) => {
  try {
    const result = await CartItem.deleteOne({ 
      user: req.userId, 
      product: req.params.productId 
    });
    
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: 'Товар не найден в корзине' });
    }
    
    res.json({ message: 'Удалено из корзины' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОЧИСТИТЬ КОРЗИНУ ====================
router.delete('/', auth, async (req, res) => {
  try {
    await CartItem.deleteMany({ user: req.userId });
    res.json({ message: 'Корзина очищена' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОЛУЧИТЬ КОЛИЧЕСТВО ТОВАРОВ ====================
router.get('/count', auth, async (req, res) => {
  try {
    const count = await CartItem.countDocuments({ user: req.userId });
    res.json({ count });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;