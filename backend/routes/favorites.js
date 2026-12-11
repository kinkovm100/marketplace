const express = require('express');
const router = express.Router();
const Favorite = require('../models/Favorite');
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');

console.log('✅ favorites.js загружен');

// ==================== ПОЛУЧИТЬ ИЗБРАННОЕ ПОЛЬЗОВАТЕЛЯ ====================
router.get('/', auth, async (req, res) => {
  try {
    const favorites = await Favorite.find({ user: req.userId })
      .populate('product')
      .sort({ createdAt: -1 });
    
    const products = favorites.map(f => f.product).filter(p => p);
    res.json(products);
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ДОБАВИТЬ В ИЗБРАННОЕ ====================
router.post('/', auth, async (req, res) => {
  try {
    const { productId } = req.body;
    
    if (!productId) {
      return res.status(400).json({ message: 'Нет ID товара' });
    }
    
    // Проверяем, существует ли товар
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }
    
    // Проверяем, есть ли уже в избранном
    const existing = await Favorite.findOne({ user: req.userId, product: productId });
    if (existing) {
      // Удаляем (toggle)
      await Favorite.findByIdAndDelete(existing._id);
      return res.json({ message: 'Удалено из избранного', isFavorite: false });
    }
    
    // Добавляем
    const favorite = new Favorite({
      user: req.userId,
      product: productId
    });
    await favorite.save();
    
    res.status(201).json({ message: 'Добавлено в избранное', isFavorite: true });
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПРОВЕРИТЬ СТАТУС ИЗБРАННОГО ====================
router.get('/check/:productId', auth, async (req, res) => {
  try {
    const favorite = await Favorite.findOne({ 
      user: req.userId, 
      product: req.params.productId 
    });
    res.json({ isFavorite: !!favorite });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ИЗ ИЗБРАННОГО ====================
router.delete('/:productId', auth, async (req, res) => {
  try {
    await Favorite.deleteOne({ 
      user: req.userId, 
      product: req.params.productId 
    });
    res.json({ message: 'Удалено из избранного' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;