const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const fs = require('fs');
const path = require('path');

// Функция с повторными попытками
async function downloadWithRetry(url, maxAttempts = 12, delayMs = 5000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      console.log(`📥 Попытка ${attempt}/${maxAttempts} скачать картинку...`);
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const buffer = await response.arrayBuffer();
      const imageBuffer = Buffer.from(buffer);

      // Проверяем, что это действительно картинка (а не заглушка/текст)
      if (contentType.includes('image') || imageBuffer.length > 10000) {
        console.log(`✅ Картинка получена (${Math.round(imageBuffer.length / 1024)} КБ)`);
        return imageBuffer;
      } else {
        console.log(`⏳ Картинка ещё не готова, ждём...`);
      }
    } catch (error) {
      console.log(`⚠️ Попытка ${attempt} не удалась: ${error.message}`);
    }

    // Ждём перед следующей попыткой
    if (attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Не удалось скачать картинку за отведённое время');
}

router.post('/save-ai-image', auth, async (req, res) => {
  try {
    const { imageUrl } = req.body;

    if (!imageUrl) {
      return res.status(400).json({ message: 'Нет URL изображения' });
    }

    let imageBuffer;
    let ext = '.jpg';

    // Base64 (на случай Hugging Face в будущем)
    if (imageUrl.startsWith('data:image')) {
      const matches = imageUrl.match(/^data:image\/(\w+);base64,(.+)$/);
      if (!matches) throw new Error('Неверный формат data URL');
      ext = '.' + matches[1];
      imageBuffer = Buffer.from(matches[2], 'base64');
    }
    // Обычный URL (Pollinations) — скачиваем с retry
    else {
      imageBuffer = await downloadWithRetry(imageUrl);
    }

    const filename = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    const filepath = path.join(__dirname, '..', 'uploads', filename);

    fs.writeFileSync(filepath, imageBuffer);

    console.log(`💾 Сохранено: /uploads/${filename}`);
    res.json({ 
      message: 'Изображение сохранено',
      imagePath: `/uploads/${filename}`
    });
  } catch (error) {
    console.error('❌ Ошибка сохранения:', error.message);
    res.status(500).json({ 
      message: 'Ошибка сохранения изображения', 
      error: error.message 
    });
  }
});

module.exports = router;