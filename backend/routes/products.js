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
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `product-${Date.now()}-${Math.random().toString(36).substr(2, 9)}${ext}`);
    }
});
const upload = multer({ 
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Только изображения'));
        }
    }
});

console.log('✅ products.js загружен');

// ==================== ПОЛУЧИТЬ ВСЕ ТОВАРЫ ====================
router.get('/', async (req, res) => {
    try {
        const { search, category, seller, limit } = req.query;
        
        const filter = {};
        
        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } }
            ];
        }
        
        if (category) {
            filter.category = category;
        }
        
        if (seller) {
            filter.seller = seller;
        }
        
        let query = Product.find(filter)
            .populate('seller', 'username')
            .sort({ createdAt: -1 });
        
        if (limit) {
            query = query.limit(parseInt(limit));
        }
        
        const products = await query;
        
        res.json({ products, count: products.length });
    } catch (error) {
        console.error('Ошибка загрузки товаров:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

// ==================== ПОЛУЧИТЬ ОДИН ТОВАР ====================
router.get('/:id', async (req, res) => {
    try {
        const product = await Product.findById(req.params.id)
            .populate('seller', 'username email');
        
        if (!product) {
            return res.status(404).json({ message: 'Товар не найден' });
        }
        
        res.json(product);
    } catch (error) {
        console.error('Ошибка загрузки товара:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

// ==================== МОИ ТОВАРЫ (ПРОДАВЕЦ) ====================
router.get('/seller/my-products', auth, async (req, res) => {
    try {
        const products = await Product.find({ seller: req.userId })
            .populate('seller', 'username')
            .sort({ createdAt: -1 });
        
        res.json(products);
    } catch (error) {
        console.error('Ошибка загрузки товаров продавца:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

// ==================== СОЗДАТЬ ТОВАР ====================
router.post('/', auth, upload.array('images', 10), async (req, res) => {
    try {
        const { title, description, price, category, stock, aiImageUrls } = req.body;
        
        if (!title || !price || !category) {
            return res.status(400).json({ message: 'Заполните обязательные поля' });
        }
        
        // Собираем все изображения
        const allImages = [];
        
        // 1. Загруженные пользователем файлы
        if (req.files && req.files.length > 0) {
            req.files.forEach(file => {
                allImages.push(`/uploads/${file.filename}`);
            });
        }
        
        // 2. ИИ-сгенерированные изображения (скачиваем и сохраняем)
        if (aiImageUrls) {
            try {
                const urls = JSON.parse(aiImageUrls);
                if (Array.isArray(urls)) {
                    for (const url of urls) {
                        try {
                            const imgRes = await fetch(url);
                            if (imgRes.ok) {
                                const buffer = await imgRes.buffer();
                                const filename = `ai-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.png`;
                                const filepath = path.join(__dirname, '../uploads', filename);
                                fs.writeFileSync(filepath, buffer);
                                allImages.push(`/uploads/${filename}`);
                            }
                        } catch (err) {
                            console.error('Ошибка сохранения ИИ-картинки:', err.message);
                        }
                    }
                }
            } catch (e) {
                console.error('Ошибка парсинга aiImageUrls:', e.message);
            }
        }
        
        const product = new Product({
            title,
            description,
            price: Number(price),
            category,
            stock: Number(stock) || 0,
            images: allImages,
            seller: req.userId
        });
        
        await product.save();
        await product.populate('seller', 'username');
        
        res.status(201).json(product);
    } catch (error) {
        console.error('Ошибка создания товара:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

// ==================== ОБНОВИТЬ ТОВАР ====================
router.put('/:id', auth, upload.array('images', 10), async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        
        if (!product) {
            return res.status(404).json({ message: 'Товар не найден' });
        }
        
        // Проверяем, что товар принадлежит пользователю или он админ
        if (product.seller.toString() !== req.userId && req.user?.role !== 'admin') {
            return res.status(403).json({ message: 'Нет доступа' });
        }
        
        const { title, description, price, category, stock } = req.body;
        
        if (title) product.title = title;
        if (description) product.description = description;
        if (price) product.price = Number(price);
        if (category) product.category = category;
        if (stock !== undefined) product.stock = Number(stock);
        
        // Добавляем новые загруженные файлы
        if (req.files && req.files.length > 0) {
            req.files.forEach(file => {
                product.images.push(`/uploads/${file.filename}`);
            });
        }
        
        await product.save();
        await product.populate('seller', 'username');
        
        res.json(product);
    } catch (error) {
        console.error('Ошибка обновления товара:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

// ==================== УДАЛИТЬ ТОВАР (ПОЛЬЗОВАТЕЛЬ) ====================
router.delete('/:id', auth, async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        
        if (!product) {
            return res.status(404).json({ message: 'Товар не найден' });
        }
        
        // Проверяем, что товар принадлежит пользователю или он админ
        if (product.seller.toString() !== req.userId && req.user?.role !== 'admin') {
            return res.status(403).json({ message: 'Нет доступа' });
        }
        
        // Удаляем файлы изображений
        if (product.images && product.images.length > 0) {
            product.images.forEach(imgPath => {
                const fullPath = path.join(__dirname, '..', imgPath);
                if (fs.existsSync(fullPath)) {
                    fs.unlinkSync(fullPath);
                }
            });
        }
        
        await Product.findByIdAndDelete(req.params.id);
        
        res.json({ message: 'Товар удалён' });
    } catch (error) {
        console.error('Ошибка удаления товара:', error);
        res.status(500).json({ message: 'Ошибка сервера', error: error.message });
    }
});

module.exports = router;
