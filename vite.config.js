import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function traderApiPlugin() {
  return {
    name: 'trader-api-plugin',
    configureServer(server) {
      server.middlewares.use('/api/trader-data', (req, res) => {
        const root = process.cwd();
        const traderDir = path.join(root, 'trader');
        const payload = {
          watchlist: readJsonSafe(path.join(traderDir, 'watchlist.json')),
          entry: readJsonSafe(path.join(traderDir, 'entry.json')),
          plan: readJsonSafe(path.join(traderDir, 'plan.json')),
          timemachine: readJsonSafe(path.join(traderDir, 'timemachine.json')),
          orders: readJsonSafe(path.join(traderDir, 'orders.json')),
          alerts: readJsonSafe(path.join(traderDir, 'alerts.json')),
          config: readJsonSafe(path.join(traderDir, 'config.json')),
        };
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(payload));
      });

      server.middlewares.use('/api/clock', (req, res) => {
        const root = process.cwd();
        execFile('python', ['trader-alerts/alerts.py', 'clock'], { cwd: root, timeout: 10000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            ok: !err,
            output: (stdout || stderr || '').trim(),
          }));
        });
      });

      server.middlewares.use('/api/news', (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const ticker = (url.searchParams.get('ticker') || 'TSLA').replace(/[^A-Za-z0-9.-]/g, '').slice(0, 10) || 'TSLA';
        const root = process.cwd();
        execFile('python', ['trader-news/news.py', '--tickers', ticker, '--hours', '24'], { cwd: root, timeout: 15000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            ok: !err,
            ticker,
            output: (stdout || stderr || '').trim(),
          }));
        });
      });

      server.middlewares.use('/api/pelosi', (req, res) => {
        const root = process.cwd();
        execFile('python', ['trader-pelosi/ptr.py', 'index', '--member', 'pelosi'], { cwd: root, timeout: 15000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            ok: !err,
            output: (stdout || stderr || '').trim(),
          }));
        });
      });

      server.middlewares.use('/api/gold', (req, res) => {
        const root = process.cwd();
        const url = new URL(req.url, 'http://localhost');
        const sym = (url.searchParams.get('symbol') || 'XAUUSD').replace(/[^A-Za-z0-9=.-]/g, '').slice(0, 10) || 'XAUUSD';
        execFile('python', ['scripts/gold_sr.py', sym], { cwd: root, timeout: 15000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          if (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: (stderr || err.message || '').trim() }));
            return;
          }
          res.end(stdout);
        });
      });

      server.middlewares.use('/api/ticker-chart', (req, res) => {
        const root = process.cwd();
        const url = new URL(req.url, 'http://localhost');
        const sym = (url.searchParams.get('symbol') || 'TSLA').replace(/[^A-Za-z0-9=.-]/g, '').slice(0, 10) || 'TSLA';
        const interval = (url.searchParams.get('interval') || '5m').replace(/[^0-9a-zA-Z]/g, '').slice(0, 5) || '5m';
        const py = `
import json, sys, urllib.request
sym, iv = sys.argv[1], sys.argv[2]
u = f'https://query2.finance.yahoo.com/v8/finance/chart/{sym}?interval={iv}&range=5d'
req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
with urllib.request.urlopen(req, timeout=10) as r:
    d = json.load(r)['chart']['result'][0]
q = d['indicators']['quote'][0]
bars = []
for t, o, h, l, c in zip(d.get('timestamp', []), q['open'], q['high'], q['low'], q['close']):
    if None not in (o, h, l, c):
        bars.append({'t': t, 'o': round(float(o), 2), 'h': round(float(h), 2), 'l': round(float(l), 2), 'c': round(float(c), 2)})
print(json.dumps({'symbol': sym, 'interval': iv, 'bars': bars[-90:]}))
`.trim();
        execFile('python', ['-c', py, sym, interval], { cwd: root, timeout: 15000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          if (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: (stderr || err.message || '').trim() }));
            return;
          }
          res.end(stdout);
        });
      });

      server.middlewares.use('/api/pipeline', (req, res) => {
        const root = process.cwd();
        const url = new URL(req.url, 'http://localhost');
        const sym = (url.searchParams.get('symbol') || 'TSLA').replace(/[^A-Za-z0-9.-]/g, '').toUpperCase().slice(0, 10) || 'TSLA';
        execFile('python', ['scripts/run_pipeline.py', sym], { cwd: root, timeout: 45000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          if (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: (stderr || err.message || '').trim() }));
            return;
          }
          res.end(stdout);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), traderApiPlugin()],
  server: {
    port: 5173,
    open: false,
  },
});
