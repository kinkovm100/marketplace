const express = require('express');
const router = express.Router();
const Review = require('../models/Review');
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');

console.log('✅ reviews.js загружен');

// ==================== ПОЛУЧИТЬ ОТЗЫВЫ ТОВАРА ====================
router.get('/:productId', async (req, res) => {
  console.log('📋 GET /reviews/:productId, id =', req.params.productId);
  try {
    const reviews = await Review.find({ product: req.params.productId })
      .populate('author', 'username')
      .sort({ createdAt: -1 });
    
    // Считаем средний рейтинг
    const avgRating = reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;
    
    res.json({ reviews, avgRating: avgRating.toFixed(1), total: reviews.length });
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СОЗДАТЬ ОТЗЫВ ====================
router.post('/', auth, async (req, res) => {
  console.log('📋 POST /reviews вызван');
  try {
    const { productId, rating, text } = req.body;
    
    if (!productId || !rating || !text) {
      return res.status(400).json({ message: 'Заполните все поля' });
    }
    
    if (rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Рейтинг должен быть от 1 до 5' });
    }
    
    // Проверяем, существует ли товар
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }
    
    // Проверяем, не оставлял ли пользователь отзыв
    const existing = await Review.findOne({ product: productId, author: req.userId });
    if (existing) {
      return res.status(400).json({ message: 'Вы уже оставили отзыв на этот товар' });
    }
    
    const review = new Review({
      product: productId,
      author: req.userId,
      rating: Number(rating),
      text
    });
    
    await review.save();
    await review.populate('author', 'username');
    
    console.log('✅ Отзыв создан:', review._id);
    res.status(201).json(review);
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ОТЗЫВ ====================
router.delete('/:id', auth, async (req, res) => {
  console.log('📋 DELETE /reviews/:id вызван');
  try {
    const review = await Review.findById(req.params.id);
    
    if (!review) {
      return res.status(404).json({ message: 'Отзыв не найден' });
    }
    
    // Только автор или админ может удалить
    if (review.author.toString() !== req.userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет прав на удаление' });
    }
    
    await Review.findByIdAndDelete(req.params.id);
    console.log('✅ Отзыв удалён');
    res.json({ message: 'Отзыв удалён' });
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;