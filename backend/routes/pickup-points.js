const express = require('express');
const router = express.Router();
const PickUpPoint = require('../models/PickUpPoint');
const { auth } = require('../middleware/auth');

console.log('✅ pickup-points.js загружен');

// ==================== ПОЛУЧИТЬ ВСЕ АКТИВНЫЕ ПВЗ (для клиентов) ====================
router.get('/', async (req, res) => {
  try {
    const points = await PickUpPoint.find({ isActive: true })
      .sort({ city: 1, name: 1 });
    res.json(points);
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ПОЛУЧИТЬ ВСЕ ПВЗ (для админа) ====================
router.get('/admin/all', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    const points = await PickUpPoint.find().sort({ createdAt: -1 });
    res.json(points);
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== СОЗДАТЬ ПВЗ (только админ) ====================
router.post('/', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    const { name, address, city, phone, workingHours, lat, lng } = req.body;
    
    if (!name || !address || !city) {
      return res.status(400).json({ message: 'Заполните обязательные поля' });
    }
    
    const point = new PickUpPoint({
      name, address, city, phone, workingHours,
      coordinates: { lat: lat || null, lng: lng || null }
    });
    
    await point.save();
    res.status(201).json(point);
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== ОБНОВИТЬ ПВЗ (только админ) ====================
router.put('/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    const point = await PickUpPoint.findById(req.params.id);
    if (!point) return res.status(404).json({ message: 'ПВЗ не найден' });
    
    const { name, address, city, phone, workingHours, isActive, lat, lng } = req.body;
    
    if (name) point.name = name;
    if (address) point.address = address;
    if (city) point.city = city;
    if (phone !== undefined) point.phone = phone;
    if (workingHours) point.workingHours = workingHours;
    if (isActive !== undefined) point.isActive = isActive;
    if (lat) point.coordinates.lat = lat;
    if (lng) point.coordinates.lng = lng;
    
    await point.save();
    res.json(point);
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

// ==================== УДАЛИТЬ ПВЗ (только админ) ====================
router.delete('/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Нет доступа' });
    }
    
    await PickUpPoint.findByIdAndDelete(req.params.id);
    res.json({ message: 'ПВЗ удалён' });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка сервера', error: error.message });
  }
});

module.exports = router;