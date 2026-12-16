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

function escapeMailHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildLevelUnlockedEmail({ to, name, level, levelTitle = '', allUnlocked = false, cohortName = '' }) {
  const safeName = String(name || 'Learner').trim();
  const subject = allUnlocked
    ? 'All 10 C++ Quest Levels Unlocked · Tensor School Bridge Course'
    : `Level ${level} Unlocked · Tensor School Bridge Course`;
  const heading = allUnlocked ? 'All 10 C++ Quest Levels Unlocked' : `Level ${level} Is Now Open`;
  const detailLine = allUnlocked
    ? 'All 10 levels of the Tensor School · C++ & Logical Thinking Bridge Course are now unlocked for your cohort.'
    : `Level ${level}${levelTitle ? ` (${levelTitle})` : ''} has been unlocked for your cohort${cohortName ? ` (${cohortName})` : ''}.`;

  const text = [
    `Hello ${safeName},`,
    '',
    detailLine,
    '',
    'Sign in to the portal to solve the challenges, earn XP & stars, and keep your streak going.',
    '',
    'Student Support: bandaleaditya04567@gmail.com | 7569939909'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
      <div style="background: #1F1B3A; color: #FFFFFF; padding: 18px 24px; border-radius: 10px 10px 0 0; border-bottom: 3px solid #01C686;">
        <h2 style="margin: 0; font-size: 18px;">Tensor School · ${escapeMailHtml(heading)}</h2>
      </div>
      <div style="border: 1px solid #E2E8F0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #FFFFFF;">
        <p style="margin-top: 0;">Hello <strong>${escapeMailHtml(safeName)}</strong>,</p>
        <p>${escapeMailHtml(detailLine)}</p>
        <p>Sign in to the portal to practice the challenges and track your progress.</p>
        <p style="margin-bottom: 0; color: #475569; font-size: 13px;">Student Support: bandaleaditya04567@gmail.com · 7569939909</p>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

function buildInterviewScheduledEmail({ to, name, status = 'Scheduled', date = '' }) {
  const safeName = String(name || 'Learner').trim();
  const whenText = date ? ` on ${date}` : '';
  const subject =
    status === 'Scheduled'
      ? `Personal Interview Scheduled${whenText} · Tensor School`
      : `Personal Interview Update (${status}) · Tensor School`;
  const detailLine =
    status === 'Scheduled'
      ? `Your personal interview for the Tensor School · C++ & Logical Thinking Bridge Course has been scheduled${whenText}.`
      : `Your personal interview status has been updated to: ${status}${whenText}.`;

  const text = [
    `Hello ${safeName},`,
    '',
    detailLine,
    '',
    'Please sign in to the portal to view your interview status and review your C++ Quest explanations before the interview.',
    '',
    'Student Support: bandaleaditya04567@gmail.com | 7569939909'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
      <div style="background: #1F1B3A; color: #FFFFFF; padding: 18px 24px; border-radius: 10px 10px 0 0; border-bottom: 3px solid #06B6D4;">
        <h2 style="margin: 0; font-size: 18px;">Tensor School · Personal Interview Update</h2>
      </div>
      <div style="border: 1px solid #E2E8F0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #FFFFFF;">
        <p style="margin-top: 0;">Hello <strong>${escapeMailHtml(safeName)}</strong>,</p>
        <p>${escapeMailHtml(detailLine)}</p>
        <p>Sign in to the portal to view your dashboard and prepare your program explanations.</p>
        <p style="margin-bottom: 0; color: #475569; font-size: 13px;">Student Support: bandaleaditya04567@gmail.com · 7569939909</p>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

function buildSelectionResultEmail({ to, name, result }) {
  const safeName = String(name || 'Learner').trim();
  let subject = 'Selection Status Update · Tensor School Bridge Course';
  let headline = 'Selection Status Update';
  let message = 'Your selection status on the Tensor School · C++ & Logical Thinking Bridge Course Portal has been updated.';
  let followUp = 'Please sign in to the portal to view your updated status.';

  if (result === 'Pass recommended') {
    subject = 'Congratulations! You Have Been Selected · Tensor School Bridge Course';
    headline = 'Selection Confirmation';
    message =
      'Congratulations! Following a thorough review of your progress and performance in the Tensor School · C++ & Logical Thinking Bridge Course, we are pleased to inform you that you have been selected to advance to the next stage.';
    followUp =
      'Please sign in to the portal to view your updated status and watch for further instructions from our team.';
  } else if (result === 'Further review') {
    subject = 'Application Update: Under Further Review · Tensor School Bridge Course';
    headline = 'Application Under Further Review';
    message =
      'Thank you for your active participation in the Tensor School · C++ & Logical Thinking Bridge Course. Your profile is currently under further review by our evaluation team.';
    followUp =
      'We appreciate your patience and will notify you as soon as a final decision is available. You may also check your status anytime on the portal.';
  } else if (result === 'Not selected') {
    subject = 'Thank You & Selection Update · Tensor School Bridge Course';
    headline = 'Selection Decision Update';
    message =
      'Thank you for your time, effort, and participation in the Tensor School · C++ & Logical Thinking Bridge Course. We truly appreciate the dedication you demonstrated throughout the programme.';
    followUp =
      'After careful consideration of all evaluations, we regret to inform you that you have not been selected for this cohort. We encourage you to keep building your C++ and problem-solving skills, and you are welcome to continue practicing on the portal.';
  }

  const text = [
    `Dear ${safeName},`,
    '',
    message,
    '',
    followUp,
    '',
    'Warm regards,',
    'Tensor School · School of CS & AI',
    'Student Support: bandaleaditya04567@gmail.com | 7569939909'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
      <div style="background: #1F1B3A; color: #FFFFFF; padding: 18px 24px; border-radius: 10px 10px 0 0; border-bottom: 3px solid #01C686;">
        <h2 style="margin: 0; font-size: 18px;">Tensor School · ${escapeMailHtml(headline)}</h2>
      </div>
      <div style="border: 1px solid #E2E8F0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #FFFFFF;">
        <p style="margin-top: 0;">Dear <strong>${escapeMailHtml(safeName)}</strong>,</p>
        <p>${escapeMailHtml(message)}</p>
        <p>${escapeMailHtml(followUp)}</p>
        <p style="margin-bottom: 4px; font-weight: 600;">Warm regards,<br>Tensor School · School of CS &amp; AI</p>
        <p style="margin-bottom: 0; color: #475569; font-size: 13px;">Student Support: bandaleaditya04567@gmail.com · 7569939909</p>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

async function dispatchMail(mail, customTransport = null) {
  const transport = customTransport || overrideTransport;
  const cfg = getMailConfig();
  if (!transport && !isMailerConfigured()) {
    return { sent: false, skipped: true };
  }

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

async function sendOtpEmail({ to, name, code }, customTransport = null) {
  return dispatchMail(buildOtpEmail({ to, name, code }), customTransport);
}

async function sendRegistrationEmail({ to, name, role = 'student' }, customTransport = null) {
  return dispatchMail(buildRegistrationEmail({ to, name, role }), customTransport);
}

async function sendLevelUnlockedEmail(payload, customTransport = null) {
  return dispatchMail(buildLevelUnlockedEmail(payload), customTransport);
}

async function sendInterviewScheduledEmail(payload, customTransport = null) {
  return dispatchMail(buildInterviewScheduledEmail(payload), customTransport);
}

async function sendSelectionResultEmail(payload, customTransport = null) {
  return dispatchMail(buildSelectionResultEmail(payload), customTransport);
}

module.exports = {
  setMailTransport,
  isMailerConfigured,
  buildOtpEmail,
  sendOtpEmail,
  buildRegistrationEmail,
  sendRegistrationEmail,
  buildLevelUnlockedEmail,
  sendLevelUnlockedEmail,
  buildInterviewScheduledEmail,
  sendInterviewScheduledEmail,
  buildSelectionResultEmail,
  sendSelectionResultEmail
};
