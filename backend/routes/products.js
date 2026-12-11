const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Настройка multer для загрузки файлов
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});

const upload = multer({ storage });

console.log('✅ products.js загружен');
console.log('🔍 Product:', typeof Product);
console.log('🔍 Product.find:', typeof Product.find);

// ==================== МОИ ТОВАРЫ (продавец) ====================
router.get('/seller/my-products', auth, async (req, res) => {
  console.log('📋 GET /seller/my-products');
  try {
    const products = await Product.find({ seller: req.userId })
      .populate('seller', 'username')
      .sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СПИСОК ВСЕХ ТОВАРОВ ====================
router.get('/', async (req, res) => {
  console.log('📋 GET /products вызван');
  try {
    const { category, search, seller, page = 1, limit = 50 } = req.query;
    const query = {};

    if (category) query.category = category;
    
    if (seller) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(seller)) {
        query.seller = new mongoose.Types.ObjectId(seller);
      }
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const products = await Product.find(query)
      .populate('seller', 'username')
      .sort({ createdAt: -1 });

    console.log('✅ Найдено товаров:', products.length);
    res.json({ products, total: products.length });
  } catch (error) {
    console.error('❌ Ошибка в GET /:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОДИН ТОВАР ПО ID ====================
router.get('/:id', async (req, res) => {
  console.log('📋 GET /products/:id вызван, id =', req.params.id);
  try {
    const product = await Product.findById(req.params.id)
      .populate('seller', 'username email');
    
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }
    
    res.json(product);
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СОЗДАТЬ ТОВАР ====================
// Обработка ИИ-изображений (массив URL)
let aiImages = [];
if (req.body.aiImageUrls) {
    try {
        const urls = JSON.parse(req.body.aiImageUrls);
        aiImages = Array.isArray(urls) ? urls : [];
    } catch (e) {
        aiImages = [];
    }
}

// Скачиваем все ИИ-картинки и сохраняем локально
const savedAiPaths = [];
for (const url of aiImages) {
    try {
        const imgRes = await fetch(url);
        const buffer = await imgRes.buffer();
        const filename = `ai-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.png`;
        const filepath = path.join(__dirname, '../uploads', filename);
        fs.writeFileSync(filepath, buffer);
        savedAiPaths.push(`/uploads/${filename}`);
    } catch (err) {
        console.error('Ошибка сохранения ИИ-картинки:', err);
    }
}

// Все изображения товара: загруженные + ИИ
const allImages = [];
if (req.files && req.files.images) {
    req.files.images.forEach(f => allImages.push(`/uploads/${f.filename}`));
}
allImages.push(...savedAiPaths);

// ==================== УДАЛИТЬ ТОВАР ====================
router.delete('/:id', auth, async (req, res) => {
  console.log('📋 DELETE /products/:id вызван');
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({ message: 'Товар не найден' });
    }
    
    // Проверка: только владелец или админ может удалить
    if (product.seller.toString() !== req.userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет прав на удаление' });
    }
    
    await Product.findByIdAndDelete(req.params.id);
    console.log('✅ Товар удалён');
    res.json({ message: 'Товар удалён' });
  } catch (error) {
    console.error('❌ Ошибка:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;