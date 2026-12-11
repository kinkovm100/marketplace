const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const { auth } = require('../middleware/auth');

console.log('✅ orders.js загружен');

// ==================== СОЗДАТЬ ЗАКАЗ ====================
router.post('/', auth, async (req, res) => {
  try {
    const { items, shippingAddress } = req.body;
    
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Корзина пуста' });
    }
    
    // Собираем товары с ценами
    const orderItems = [];
    let totalAmount = 0;
    
    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(404).json({ message: `Товар не найден` });
      }
      
      if (product.stock < item.quantity) {
        return res.status(400).json({ 
          message: `Недостаточно "${product.title}" на складе. Доступно: ${product.stock}` 
        });
      }
      
      const itemPrice = product.price * item.quantity;
      totalAmount += itemPrice;
      
      orderItems.push({
        product: product._id,
        quantity: item.quantity,
        price: product.price  // Фиксируем цену на момент заказа
      });
      
      // Уменьшаем склад
      product.stock -= item.quantity;
      await product.save();
    }
    
    // Применяем скидку
    if (shippingAddress?.promo) {
      const promos = {
        'SALE10': 10, 'SALE20': 20, 'VIP': 30
      };
      const discount = promos[shippingAddress.promo] || 0;
      if (discount > 0) {
        totalAmount = totalAmount * (100 - discount) / 100;
      }
    }
    
    // Добавляем доставку
    const delivery = shippingAddress?.delivery || 'courier';
    if (delivery === 'courier' && totalAmount < 5000) {
      totalAmount += 300;
    } else if (delivery === 'post') {
      totalAmount += 500;
    }
    // pickup = бесплатно
    
    const order = new Order({
      buyer: req.userId,
      items: orderItems,
      totalAmount: Math.round(totalAmount),
      status: 'pending',
      shippingAddress
    });
    
    await order.save();
    
    // Возвращаем заказ с подгруженными товарами
    await order.populate('items.product', 'title price images');
    
    res.status(201).json({ 
      message: 'Заказ оформлен', 
      order 
    });
  } catch (error) {
    console.error('Ошибка создания заказа:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== МОИ ЗАКАЗЫ ====================
router.get('/my-orders', auth, async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.userId })
      .populate('items.product', 'title price images')
      .populate('shippingAddress.pickupPointId', 'name address city')
      .sort({ createdAt: -1 });
    
    res.json(orders);
  } catch (error) {
    console.error('Ошибка загрузки заказов:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОДИН ЗАКАЗ ПО ID ====================
router.get('/:id', auth, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('buyer', 'username email')
      .populate('items.product', 'title price images')
      .populate('shippingAddress.pickupPointId', 'name address city');
    
    if (!order) {
      return res.status(404).json({ message: 'Заказ не найден' });
    }
    
    // Проверяем, что заказ принадлежит пользователю или он админ
    if (order.buyer._id.toString() !== req.userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа к этому заказу' });
    }
    
    res.json(order);
  } catch (error) {
    console.error('Ошибка загрузки заказа:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ВСЕ ЗАКАЗЫ (ТОЛЬКО АДМИН) ====================
router.get('/', auth, async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    const orders = await Order.find()
      .populate('buyer', 'username email')
      .populate('items.product', 'title price images')
      .populate('shippingAddress.pickupPointId', 'name address city')
      .sort({ createdAt: -1 });
    
    res.json(orders);
  } catch (error) {
    console.error('Ошибка загрузки всех заказов:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ИЗМЕНИТЬ СТАТУС ЗАКАЗА (ТОЛЬКО АДМИН) ====================
router.put('/:id/status', auth, async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    const { status } = req.body;
    
    const validStatuses = ['pending', 'confirmed', 'shipped', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Неверный статус' });
    }
    
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Заказ не найден' });
    }
    
    // Если заказ отменяется — возвращаем товары на склад
    if (status === 'cancelled' && order.status !== 'cancelled') {
      for (const item of order.items) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: { stock: item.quantity }
        });
      }
    }
    
    order.status = status;
    await order.save();
    
    await order.populate('buyer', 'username email');
    await order.populate('items.product', 'title price images');
    
    res.json({ message: 'Статус обновлён', order });
  } catch (error) {
    console.error('Ошибка изменения статуса:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОТМЕНИТЬ ЗАКАЗ (ПОЛЬЗОВАТЕЛЬ) ====================
router.put('/:id/cancel', auth, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ message: 'Заказ не найден' });
    }
    
    if (order.buyer.toString() !== req.userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    if (order.status === 'completed' || order.status === 'cancelled') {
      return res.status(400).json({ message: 'Нельзя отменить этот заказ' });
    }
    
    // Возвращаем товары на склад
    for (const item of order.items) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stock: item.quantity }
      });
    }
    
    order.status = 'cancelled';
    await order.save();
    
    res.json({ message: 'Заказ отменён', order });
  } catch (error) {
    console.error('Ошибка отмены заказа:', error);
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;