const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');

const OLLAMA_URL = 'http://localhost:11434/api/generate';
const MODEL = 'qwen2.5:7b';
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const CF_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const SYSTEM_PROMPT = 'Ты — профессиональный копирайтер для маркетплейсов. Всегда отвечай только на русском языке, грамотным литературным языком. Не используй английские слова.';

// Ракурсы для генерации набора фото
const PRODUCT_ANGLES = [
  { key: 'front', label: 'Вид спереди', prompt: 'front view, straight on, centered' },
  { key: 'side', label: 'Вид сбоку', prompt: 'side view, profile, 90 degrees angle' },
  { key: 'back', label: 'Вид сзади', prompt: 'back view, rear view' },
  { key: 'top', label: 'Вид сверху', prompt: 'top view, bird eye view, from above' },
  { key: 'detail', label: 'Крупный план', prompt: 'close-up detail shot, macro, showing texture and quality' },
  { key: 'lifestyle', label: 'В использовании', prompt: 'lifestyle photo, in real environment, being used naturally' }
];

// ==================== ГЕНЕРАЦИЯ ОДНОЙ КАРТИНКИ ====================
router.post('/generate-image', auth, async (req, res) => {
  try {
    const { prompt, style } = req.body;
    if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
      return res.status(500).json({ message: 'Cloudflare не настроен' });
    }

    const fullPrompt = `${prompt}. ${style || 'professional product photo, white background, studio lighting, high quality, detailed, realistic'}`;
    console.log('🎨 Генерация одной картинки...');

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${CF_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: fullPrompt })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Cloudflare error ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = await response.json();
    if (!data.result?.image) throw new Error('Пустой ответ от Cloudflare');

    res.json({ imageUrl: `data:image/png;base64,${data.result.image}`, source: 'cloudflare' });
  } catch (error) {
    console.error('❌ Ошибка:', error.message);
    res.status(500).json({ message: 'Ошибка: ' + error.message });
  }
});

// ==================== ГЕНЕРАЦИЯ НАБОРА ФОТО (6 РАКУРСОВ) ====================
router.post('/generate-image-set', auth, async (req, res) => {
  try {
    const { productName } = req.body;
    if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
      return res.status(500).json({ message: 'Cloudflare не настроен' });
    }
    if (!productName) {
      return res.status(400).json({ message: 'Укажите название товара' });
    }

    console.log(`📸 Генерация набора фото для: ${productName}`);
    const results = [];

    for (const angle of PRODUCT_ANGLES) {
      console.log(`  🎯 ${angle.label}...`);
      
      const prompt = `${productName}, ${angle.prompt}, professional product photography, white background, studio lighting, high quality, detailed, realistic, commercial photo`;
      
      try {
        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
          {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${CF_API_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt })
          }
        );

        if (!response.ok) {
          const errorText = await response.text();
          console.error(`  ❌ ${angle.label}: ${errorText.slice(0, 100)}`);
          results.push({ key: angle.key, label: angle.label, error: 'Ошибка генерации' });
          continue;
        }

        const data = await response.json();
        if (data.result?.image) {
          results.push({ 
            key: angle.key, 
            label: angle.label, 
            imageUrl: `data:image/png;base64,${data.result.image}` 
          });
          console.log(`  ✅ ${angle.label} готово`);
        } else {
          results.push({ key: angle.key, label: angle.label, error: 'Пустой ответ' });
        }
      } catch (err) {
        console.error(`  ❌ ${angle.label}: ${err.message}`);
        results.push({ key: angle.key, label: angle.label, error: err.message });
      }
    }

    console.log(`✅ Набор готов: ${results.filter(r => r.imageUrl).length}/${PRODUCT_ANGLES.length} картинок`);
    res.json({ images: results, source: 'cloudflare' });
  } catch (error) {
    console.error('❌ Ошибка генерации набора:', error.message);
    res.status(500).json({ message: 'Ошибка: ' + error.message });
  }
});

// ==================== ГЕНЕРАЦИЯ ОПИСАНИЯ (OLLAMA) ====================
router.post('/generate-description', auth, async (req, res) => {
  try {
    const { title, category, keywords } = req.body;
    const prompt = `Напиши продающее описание товара для маркетплейса на русском языке.

Название товара: ${title}
Категория: ${category}
Ключевые слова: ${keywords || 'не указаны'}

Требования:
- Объём: 100-150 слов
- Тон: продающий, но честный и профессиональный
- Укажи преимущества, особенности, для кого подходит
- Пиши связным текстом, абзацами (2-3 абзаца)
- НЕ используй английские слова
- Только описание товара, без пояснений`;

    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL, prompt, system: SYSTEM_PROMPT,
        stream: false, options: { temperature: 0.7 }
      })
    });

    if (!response.ok) throw new Error(`Ollama ошибка: ${response.status}`);
    const data = await response.json();
    res.json({ description: data.response.trim() });
  } catch (error) {
    res.status(500).json({ message: 'Ollama не запущена', error: error.message });
  }
});

// ==================== ПОДСКАЗКА КАТЕГОРИЙ (OLLAMA) ====================
router.post('/suggest-categories', auth, async (req, res) => {
  try {
    const { title, description } = req.body;
    const prompt = `Предложи ровно 5 категорий для маркетплейса.
Название: ${title}
Описание: ${description || 'не указано'}
Формат: только 5 категорий через запятую на русском.`;

    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL, prompt, system: SYSTEM_PROMPT,
        stream: false, options: { temperature: 0.5 }
      })
    });

    const data = await response.json();
    const categories = data.response.trim()
      .split(',').map(c => c.trim().replace(/^[\d\.\-\*\s]+|[\s\.\-]+$/g, ''))
      .filter(c => c && c.length > 1 && c.length < 50).slice(0, 5);
    res.json({ categories });
  } catch (error) {
    res.status(500).json({ message: 'Ошибка', error: error.message });
  }
});

// ==================== УДАЛЕНИЕ ФОНА (CLOUDFLARE) ====================
router.post('/remove-background', auth, async (req, res) => {
  try {
    const { image } = req.body;
    
    if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
      return res.status(500).json({ message: 'Cloudflare не настроен' });
    }
    
    if (!image) {
      return res.status(400).json({ message: 'Нет изображения' });
    }

    console.log('🪄 Удаление фона через Cloudflare...');

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/briaai/rembg`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${CF_API_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ image: `data:image/png;base64,${image}` })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Cloudflare error ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = await response.json();
    
    if (!data.result?.image) {
      throw new Error('Пустой ответ от Cloudflare');
    }

    const dataUrl = `data:image/png;base64,${data.result.image}`;
    console.log('✅ Фон удалён');
    
    res.json({ imageUrl: dataUrl });
  } catch (error) {
    console.error('❌ Ошибка удаления фона:', error.message);
    res.status(500).json({ message: 'Ошибка: ' + error.message });
  }
});

module.exports = router;