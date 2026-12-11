require('dotenv').config();
const nodemailer = require('nodemailer');

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('📧 EMAIL_USER:', process.env.EMAIL_USER);
console.log('🔑 EMAIL_PASS длина:', process.env.EMAIL_PASS?.length);
console.log('🔑 EMAIL_PASS содержит пробелы:', /\s/.test(process.env.EMAIL_PASS));
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const domain = process.env.EMAIL_USER.split('@')[1].toLowerCase();
console.log('🌐 Домен:', domain);

let transporter;
if (domain === 'gmail.com') {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
} else if (domain === 'yandex.ru' || domain === 'ya.ru') {
  transporter = nodemailer.createTransport({
    host: 'smtp.yandex.ru',
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
} else if (domain === 'mail.ru') {
  transporter = nodemailer.createTransport({
    host: 'smtp.mail.ru',
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
}

transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Ошибка:', error.message);
    console.error('📝 Полный текст:', error);
  } else {
    console.log('✅ SMTP подключён! Можно отправлять письма.');
  }
});