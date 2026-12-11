const nodemailer = require('nodemailer');

// База SMTP-серверов (для ОТПРАВИТЕЛЯ)
const SMTP_PROVIDERS = {
  'gmail.com':      { host: 'smtp.gmail.com',          port: 465, secure: true,  name: 'Gmail' },
  'googlemail.com': { host: 'smtp.gmail.com',          port: 465, secure: true,  name: 'Gmail' },
  'yandex.ru':      { host: 'smtp.yandex.ru',          port: 465, secure: true,  name: 'Яндекс' },
  'yandex.com':     { host: 'smtp.yandex.com',         port: 465, secure: true,  name: 'Яндекс' },
  'ya.ru':          { host: 'smtp.yandex.ru',          port: 465, secure: true,  name: 'Яндекс' },
  'mail.ru':        { host: 'smtp.mail.ru',            port: 465, secure: true,  name: 'Mail.ru' },
  'bk.ru':          { host: 'smtp.mail.ru',            port: 465, secure: true,  name: 'Mail.ru' },
  'list.ru':        { host: 'smtp.mail.ru',            port: 465, secure: true,  name: 'Mail.ru' },
  'inbox.ru':       { host: 'smtp.mail.ru',            port: 465, secure: true,  name: 'Mail.ru' },
  'outlook.com':    { host: 'smtp-mail.outlook.com',   port: 587, secure: false, requireTLS: true, name: 'Outlook' },
  'hotmail.com':    { host: 'smtp-mail.outlook.com',   port: 587, secure: false, requireTLS: true, name: 'Outlook' },
  'live.com':       { host: 'smtp-mail.outlook.com',   port: 587, secure: false, requireTLS: true, name: 'Outlook' },
  'rambler.ru':     { host: 'smtp.rambler.ru',         port: 465, secure: true,  name: 'Rambler' }
};

// Определяем хост по ДОМЕНУ ОТПРАВИТЕЛЯ (EMAIL_USER), а не получателя!
function getSenderConfig() {
  const senderEmail = process.env.EMAIL_USER || '';
  const domain = senderEmail.split('@')[1]?.toLowerCase() || '';
  const config = SMTP_PROVIDERS[domain];
  
  if (config) {
    console.log(`📧 Отправитель: ${senderEmail} (${config.name})`);
    return config;
  }
  
  console.log(`📧 Отправитель: ${senderEmail} (неизвестный домен, использую Gmail)`);
  return SMTP_PROVIDERS['gmail.com'];
}

// Генерация 6-значного кода
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Отправка кода
async function sendVerificationCode(toEmail, code) {
  const senderConfig = getSenderConfig();
  
  const transporter = nodemailer.createTransport({
    host: senderConfig.host,
    port: senderConfig.port,
    secure: senderConfig.secure,
    requireTLS: senderConfig.requireTLS || false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });

  const mailOptions = {
    from: `"Маркетплейс" <${process.env.EMAIL_USER}>`,
    to: toEmail,  // ← сюда может быть ЛЮБОЙ email (outlook, yandex и т.д.)
    subject: '🔐 Код подтверждения регистрации',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 15px 15px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0;">🛍️ Маркетплейс</h1>
        </div>
        <div style="background: white; padding: 30px; border-radius: 0 0 15px 15px; box-shadow: 0 4px 20px rgba(0,0,0,0.1);">
          <h2 style="color: #2d3748; margin-top: 0;">Добро пожаловать!</h2>
          <p style="color: #4a5568; font-size: 16px;">Ваш код подтверждения:</p>
          <div style="background: #f0f4ff; padding: 25px; border-radius: 12px; text-align: center; margin: 25px 0; border: 2px dashed #667eea;">
            <span style="font-size: 42px; font-weight: bold; color: #667eea; letter-spacing: 8px;">${code}</span>
          </div>
          <p style="color: #718096; font-size: 14px; line-height: 1.6;">
            Код действителен <strong>10 минут</strong>.<br>
            Если вы не регистрировались — проигнорируйте это письмо.
          </p>
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; text-align: center;">
            <p style="color: #a0aec0; font-size: 12px; margin: 0;">
              Отправлено через ${senderConfig.name} • Маркетплейс © 2026
            </p>
          </div>
        </div>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
  console.log(`✅ Код отправлен на ${toEmail} через ${senderConfig.name}: ${code}`);
}

module.exports = { sendVerificationCode, generateCode };