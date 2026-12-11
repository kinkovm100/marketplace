require('dotenv').config();
const mongoose = require('mongoose');

console.log('=== ТЕСТИРОВАНИЕ ПОДКЛЮЧЕНИЯ К MONGODB ===');
console.log('Строка подключения:', process.env.MONGODB_URI);
console.log('');

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ УСПЕХ! MongoDB подключен успешно');
    console.log('База данных:', mongoose.connection.name);
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ ОШИБКА ПОДКЛЮЧЕНИЯ:');
    console.error(err.message);
    console.error('');
    console.error('Код ошибки:', err.code);
    console.error('Полная ошибка:', err);
    process.exit(1);
  });