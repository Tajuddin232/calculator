import express from 'express';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const app = express();
app.use(express.json({ limit: '10kb' }));
await mongoose.connect(process.env.MONGO_URI || 'mongodb://tajuddinsyed2005_db_user:cpn1ctQVtRYMCiT9@ac-vawbtm2-shard-00-00.qwbsiir.mongodb.net:27017,ac-vawbtm2-shard-00-01.qwbsiir.mongodb.net:27017,ac-vawbtm2-shard-00-02.qwbsiir.mongodb.net:27017/?ssl=true&replicaSet=atlas-uh2q07-shard-0&authSource=admin&compressors=zlib');

const Sale = mongoose.model('Sale', new mongoose.Schema({
  purchasePrice: { type: Number, required: true, min: 0 },
  sellingPrice: { type: Number, required: true, min: 0 },
  profit: { type: Number, required: true },
  soldAt: { type: Date, default: Date.now, index: true },
}, { timestamps: { createdAt: true, updatedAt: false } }));

// ---- Asia/Kolkata helpers (fixed +05:30, no DST). Dates are stored in UTC. ----
const OFF = 330 * 60000;
const istISO = (d) => new Date(d.getTime() + OFF).toISOString();
const pad = (n) => String(n).padStart(2, '0');
const startOf = (s) => new Date(`${s}T00:00:00+05:30`);
const round = (n) => Math.round(n * 100) / 100;
const totals = (list) => list.reduce((t, s) => ({
  sales: round(t.sales + s.sellingPrice), cost: round(t.cost + s.purchasePrice),
  profit: round(t.profit + s.profit), pairs: t.pairs + 1,
}), { sales: 0, cost: 0, profit: 0, pairs: 0 });
const between = (a, b) => Sale.find({ soldAt: { $gte: a, $lt: b } }).sort({ soldAt: 1 }).lean();
const group = (list, keyFn) => {
  const m = new Map();
  list.forEach((s) => { const k = keyFn(s); m.set(k, [...(m.get(k) || []), s]); });
  return m;
};
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const bad = (res, msg) => res.status(400).json({ error: msg });

const money = (v) => {
  if (v === '' || v === null || v === undefined || typeof v === 'boolean') return NaN;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 10000000 ? round(n) : NaN;
};

// ---- Sales ----
app.post('/api/sales', wrap(async (req, res) => {
  const purchasePrice = money(req.body?.purchasePrice);
  const sellingPrice = money(req.body?.sellingPrice);
  if (Number.isNaN(purchasePrice) || Number.isNaN(sellingPrice)) return bad(res, 'Enter valid prices (0 or more).');
  const sale = await Sale.create({ purchasePrice, sellingPrice, profit: round(sellingPrice - purchasePrice), soldAt: new Date() });
  res.status(201).json(sale);
}));

app.get('/api/sales', wrap(async (req, res) => {
  const all = await Sale.find().sort({ soldAt: 1 }).lean();
  const numbered = all.map((s, i) => ({ ...s, no: i + 1 })).reverse();
  res.json(numbered.slice(0, Math.min(Number(req.query.limit) || 500, 2000)));
}));

app.delete('/api/sales/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return bad(res, 'Invalid sale.');
  const r = await Sale.findByIdAndDelete(req.params.id);
  if (!r) return res.status(404).json({ error: 'Sale not found.' });
  res.json({ ok: true });
}));

// ---- Reports (always calculated from raw sales) ----
app.get('/api/reports/daily', wrap(async (req, res) => {
  const date = req.query.date || istISO(new Date()).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad(res, 'Invalid date.');
  const start = startOf(date);
  const sales = await between(start, new Date(start.getTime() + 86400000));
  res.json({ date, totals: totals(sales), sales });
}));

app.get('/api/reports/monthly', wrap(async (req, res) => {
  const month = req.query.month || istISO(new Date()).slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad(res, 'Invalid month.');
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  const sales = await between(startOf(`${month}-01`), startOf(`${next}-01`));
  const days = [...group(sales, (s) => istISO(s.soldAt).slice(0, 10))].map(([date, l]) => ({ date, ...totals(l) }));
  res.json({ month, totals: totals(sales), days });
}));

app.get('/api/reports/yearly', wrap(async (req, res) => {
  const year = Number(req.query.year) || Number(istISO(new Date()).slice(0, 4));
  if (year < 2000 || year > 2200) return bad(res, 'Invalid year.');
  const sales = await between(startOf(`${year}-01-01`), startOf(`${year + 1}-01-01`));
  const byMonth = group(sales, (s) => Number(istISO(s.soldAt).slice(5, 7)));
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, ...totals(byMonth.get(i + 1) || []) }));
  res.json({ year, totals: totals(sales), months });
}));

// ---- Backup: downloads every sale as JSON ----
app.get('/api/export', wrap(async (_req, res) => {
  const all = await Sale.find().sort({ soldAt: 1 }).lean();
  res.setHeader('Content-Disposition', `attachment; filename="shoecalc-backup-${istISO(new Date()).slice(0, 10)}.json"`);
  res.json(all);
}));

// ---- Serve built frontend in production ----
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Server error. Please try again.' }); });
app.listen(process.env.PORT || 5000, () => console.log('ShoeCalc running'));
