const nodemailer = require('nodemailer');

let overrideTransport = null;

function setMailTransport(transport) {
  overrideTransport = transport || null;
}

function getMailConfig() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const host = (process.env.SMTP_HOST || (user.endsWith('@gmail.com') ? 'smtp.gmail.com' : '')).trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from = (process.env.SMTP_FROM || (user ? `"Tensor School Bridge Course" <${user}>` : '')).trim();
  return { host, port, user, pass, from };
}

function isMailerConfigured() {
  if (overrideTransport) return true;
  const cfg = getMailConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

function buildOtpEmail({ to, name, code }) {
  const safeName = String(name || 'Learner').trim();
  const subject = 'Your Tensor School Verification Code';
  const text = [
    `Hello ${safeName},`,
    '',
    `Your 6-digit verification code for the Tensor School · C++ & Logical Thinking Bridge Course Portal is: ${code}`,
    '',
    'This code expires in 10 minutes. Enter it on the verification screen to activate your account.',
    '',
    'Student Support: bandaleaditya04567@gmail.com | 7569939909'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
      <div style="background: #1F1B3A; color: #FFFFFF; padding: 18px 24px; border-radius: 10px 10px 0 0; border-bottom: 3px solid #01C686;">
        <h2 style="margin: 0; font-size: 18px;">Tensor School · Email Verification</h2>
      </div>
      <div style="border: 1px solid #E2E8F0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #FFFFFF;">
        <p style="margin-top: 0;">Hello <strong>${safeName.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</strong>,</p>
        <p>Use this 6-digit verification code to verify your real email address:</p>
        <div style="font-size: 28px; font-weight: 800; letter-spacing: 6px; text-align: center; background: #F1F5F9; color: #1F1B3A; padding: 14px; border-radius: 8px; margin: 16px 0;">
          ${String(code)}
        </div>
        <p style="font-size: 13px; color: #475569;">This code expires in 10 minutes.</p>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

function buildRegistrationEmail({ to, name, role = 'student' }) {
  const safeName = String(name || 'Learner').trim();
  const isTeacher = role === 'faculty';
  const subject = 'Welcome to Tensor School · C++ & Logical Thinking Bridge Course Portal';
  const roleLine = isTeacher
    ? 'Your Faculty / Teacher account has been registered on the Tensor School Bridge Course Portal.'
    : 'You have successfully registered to the Tensor School · C++ & Logical Thinking Bridge Course Portal.';

  const text = [
    `Hello ${safeName},`,
    '',
    roleLine,
    '',
    'You can now sign in with your registered email and password to access all 10 C++ Quest levels, solve challenges, and track your progress.',
    '',
    'Need help? Contact Student Support:',
    'Email: bandaleaditya04567@gmail.com',
    'Phone: 7569939909',
    '',
    'Best regards,',
    'Tensor School · School of CS & AI'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
      <div style="background: #1F1B3A; color: #FFFFFF; padding: 20px 24px; border-radius: 10px 10px 0 0; border-bottom: 3px solid #01C686;">
        <h2 style="margin: 0; font-size: 18px;">Tensor School · C++ &amp; Logical Thinking Bridge Course</h2>
      </div>
      <div style="border: 1px solid #E2E8F0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #FFFFFF;">
        <p style="margin-top: 0;">Hello <strong>${safeName.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</strong>,</p>
        <p>${roleLine}</p>
        <p>You can now sign in with your email and password to explore the 10-level C++ Quest and track your progress.</p>
        <div style="background: #F8FAFC; border-left: 4px solid #06B6D4; padding: 12px 16px; margin: 16px 0;">
          <strong>Student Support</strong><br>
          Email: <a href="mailto:bandaleaditya04567@gmail.com">bandaleaditya04567@gmail.com</a><br>
          Phone: <a href="tel:7569939909">7569939909</a>
        </div>
        <p style="margin-bottom: 0; color: #475569; font-size: 13px;">Tensor School · School of CS &amp; AI</p>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

async function sendOtpEmail({ to, name, code }, customTransport = null) {
  const transport = customTransport || overrideTransport;
  const cfg = getMailConfig();
  if (!transport && !isMailerConfigured()) {
    return { sent: false, skipped: true };
  }

  const mail = buildOtpEmail({ to, name, code });
  const activeTransport =
    transport ||
    nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      }
    });

  const info = await activeTransport.sendMail({
    from: cfg.from || 'noreply@tensorschool.org',
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html
  });

  return { sent: true, messageId: info && info.messageId ? info.messageId : null };
}

async function sendRegistrationEmail({ to, name, role = 'student' }, customTransport = null) {
  const transport = customTransport || overrideTransport;
  const cfg = getMailConfig();
  if (!transport && !isMailerConfigured()) {
    return { sent: false, skipped: true };
  }

  const mail = buildRegistrationEmail({ to, name, role });
  const activeTransport =
    transport ||
    nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      }
    });

  const info = await activeTransport.sendMail({
    from: cfg.from || 'noreply@tensorschool.org',
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html
  });

  return { sent: true, messageId: info && info.messageId ? info.messageId : null };
}

module.exports = {
  setMailTransport,
  isMailerConfigured,
  buildOtpEmail,
  sendOtpEmail,
  buildRegistrationEmail,
  sendRegistrationEmail
};
