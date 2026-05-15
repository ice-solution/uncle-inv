/**
 * Serves static invitation from ./public and stores RSVPs in MongoDB.
 * Configure MONGO_URI in .env (see .env.example).
 */

require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

const Rsvp = require('./models/Rsvp');
const { sendNewInvitationEmail } = require('./lib/mailer');

const app = express();
const PORT = Number(process.env.PORT) || 7127;
const HOST = process.env.HOST || '127.0.0.1';
const publicDir = path.join(__dirname, 'public');

app.set('trust proxy', 1);
app.use(express.json({ limit: '48kb' }));

app.get('/api/health', (req, res) => {
  const mongoOk = mongoose.connection.readyState === 1;
  res.json({ ok: true, mongo: mongoOk });
});

app.post('/api/rsvp', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      ok: false,
      error: 'Database unavailable. Set MONGO_URI and restart the service.',
    });
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
  const organization =
    typeof req.body.organization === 'string' ? req.body.organization.trim() : '';
  if (!name || !phone || !organization) {
    return res.status(400).json({ ok: false, error: 'Missing required fields.' });
  }

  const guests = parseInt(String(req.body.guests), 10);
  if (!Number.isInteger(guests) || guests < 1 || guests > 99) {
    return res.status(400).json({ ok: false, error: 'Invalid guest count.' });
  }

  try {
    const doc = await Rsvp.create({ name, phone, organization, guests });

    let totalGuestsAll = guests;
    try {
      const agg = await Rsvp.aggregate([
        { $group: { _id: null, total: { $sum: '$guests' } } },
      ]).exec();
      if (agg.length && typeof agg[0].total === 'number') {
        totalGuestsAll = agg[0].total;
      }
    } catch (sumErr) {
      console.warn('[rsvp] total guests aggregate failed:', sumErr.message);
    }

    try {
      await sendNewInvitationEmail({
        name,
        organization,
        guests,
        phone,
        totalGuestsAll,
      });
    } catch (mailErr) {
      console.error('[mail] notification failed:', mailErr.message || mailErr);
    }

    return res.status(201).json({ ok: true, id: doc._id });
  } catch (err) {
    console.error('RSVP save error:', err);
    return res.status(500).json({ ok: false, error: 'Could not save RSVP.' });
  }
});

app.use(express.static(publicDir, { index: 'index.html' }));

async function start() {
  const uri = process.env.MONGO_URI;
  if (!uri || !String(uri).trim()) {
    console.warn('[warn] MONGO_URI is empty — static site works, POST /api/rsvp returns 503.');
  } else {
    await mongoose.connect(uri);
    console.log('[ok] MongoDB connected');
  }

  app.listen(PORT, HOST, () => {
    console.log(`[ok] http://${HOST}:${PORT}/`);
  });
}

start().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
