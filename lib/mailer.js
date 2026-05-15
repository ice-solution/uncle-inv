const nodemailer = require('nodemailer');

/**
 * @returns {import('nodemailer').Transporter | null}
 */
function getTransporter() {
  const host = process.env.EMAIL_HOST && String(process.env.EMAIL_HOST).trim();
  const port = Number(process.env.EMAIL_PORT || process.env.SMTP_PORT || 587);
  const user =
    (process.env.EMAIL_USER && String(process.env.EMAIL_USER).trim()) ||
    (process.env.MAIL_USER && String(process.env.MAIL_USER).trim()) ||
    '';
  const pass =
    (process.env.EMAIL_PASS && String(process.env.EMAIL_PASS).trim()) ||
    (process.env.MAIL_PASS && String(process.env.MAIL_PASS).trim()) ||
    '';

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

function parseMailTo() {
  const raw = process.env.MAIL_TO != null ? String(process.env.MAIL_TO) : '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getFromAddress() {
  const explicit = process.env.EMAIL_FROM && String(process.env.EMAIL_FROM).trim();
  if (explicit) return explicit;
  const user =
    (process.env.EMAIL_USER && String(process.env.EMAIL_USER).trim()) ||
    (process.env.MAIL_USER && String(process.env.MAIL_USER).trim()) ||
    'noreply@localhost';
  return `"Pickle Vibes RSVP" <${user}>`;
}

/**
 * @param {{ name: string; organization: string; guests: number; phone: string; totalGuestsAll: number }} opts
 */
async function sendNewInvitationEmail(opts) {
  const { name, organization, guests, phone, totalGuestsAll } = opts;
  const transporter = getTransporter();
  const to = parseMailTo();

  if (!transporter) {
    console.warn('[mail] skipped: set EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS');
    return;
  }
  if (to.length === 0) {
    console.warn('[mail] skipped: set MAIL_TO (comma-separated addresses)');
    return;
  }

  const line = `new invitation{{${name},${organization},${guests}}}`;
  const text = `${line}

Phone: ${phone}

Total guests (sum of "guests" across entire RSVP collection): ${totalGuestsAll}
`;

  const html = `
<p><strong>new invitation</strong><br />
<code>{{${escapeHtml(name)},${escapeHtml(organization)},${guests}}}</code></p>
<p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
<p><strong>Total guests (entire collection):</strong> ${totalGuestsAll}</p>
`.trim();

  await transporter.sendMail({
    from: getFromAddress(),
    to: to.join(', '),
    subject: process.env.MAIL_SUBJECT || 'New invitation RSVP',
    text,
    html,
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = { sendNewInvitationEmail, getTransporter, parseMailTo };
