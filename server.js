// Servidor do Grau na Quebrada: entrega o jogo e repassa a posição dos jogadores.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORTA = process.env.PORT || 3000;
const MAXIMO = 16;
// aceita o index.html na mesma pasta ou dentro de public/
const PAGINA = [path.join(__dirname, 'index.html'), path.join(__dirname, 'public', 'index.html')].find(fs.existsSync);

const ARQUIVOS = { '/manifest.json': 'application/manifest+json', '/sw.js': 'text/javascript', '/icone-192.png': 'image/png', '/icone-512.png': 'image/png' };
const web = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const tipo = url === '/' ? 'text/html; charset=utf-8' : Object.hasOwn(ARQUIVOS, url) ? ARQUIVOS[url] : null;
  const arquivo = url === '/' ? PAGINA : path.join(__dirname, url.slice(1));
  if (!tipo || !fs.existsSync(arquivo)) { res.writeHead(404); return res.end('Não encontrado'); }
  res.writeHead(200, { 'Content-Type': tipo });
  fs.createReadStream(arquivo).pipe(res);
});

const wss = new WebSocketServer({ server: web, maxPayload: 1024 });
const jogadores = new Map();
let proximoId = 1;

const num = (v, lim) => (Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
const manda = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

wss.on('connection', (ws) => {
  if (jogadores.size >= MAXIMO) { manda(ws, { t: 'cheio' }); return ws.close(); }
  const j = { id: proximoId++, ws, estado: null, tiro: 0, msgs: 0, vivo: true };
  jogadores.set(j.id, j);
  manda(ws, { t: 'oi', id: j.id });
  ws.on('pong', () => (j.vivo = true));
  ws.on('error', () => {});
  ws.on('message', (dados) => {
    if (++j.msgs > 40) return; // limite por segundo
    let m;
    try { m = JSON.parse(dados); } catch { return; }
    if (!m) return;
    if (m.t === 'eu') {
      j.estado = {
        n: String(m.n || 'Piloto').slice(0, 14),
        x: num(m.x, 500), y: num(m.y, 50), z: num(m.z, 500),
        h: num(m.h, 1e6), a: num(m.a, 2), l: num(m.l, 2),
        m: Math.max(0, Math.min(9, m.m | 0)),
        k: Number.isInteger(m.k) && m.k >= 0 && m.k <= 5 ? m.k : -1,
        c: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#c4151c',
        pe: !!m.pe,
      };
    } else if (m.t === 'tiro') {
      const alvo = jogadores.get(m.alvo);
      if (!alvo || !alvo.estado || !j.estado || Date.now() - j.tiro < 130) return;
      if (Math.hypot(alvo.estado.x - j.estado.x, alvo.estado.z - j.estado.z) > 70) return;
      j.tiro = Date.now();
      manda(alvo.ws, { t: 'levou', de: j.id, dano: [1, 2, 1, 3, 2][m.arma] || 1 });
    }
  });
  ws.on('close', () => jogadores.delete(j.id));
});

// 12 vezes por segundo, cada um recebe a posição dos outros
setInterval(() => {
  for (const j of jogadores.values()) {
    const outros = [];
    for (const o of jogadores.values()) if (o !== j && o.estado) outros.push({ id: o.id, ...o.estado });
    manda(j.ws, { t: 'todos', lista: outros });
  }
}, 80);
setInterval(() => { for (const j of jogadores.values()) j.msgs = 0; }, 1000);
setInterval(() => {
  for (const j of jogadores.values()) {
    if (!j.vivo) { j.ws.terminate(); continue; }
    j.vivo = false;
    j.ws.ping();
  }
}, 30000);

web.listen(PORTA, () => console.log(`Servidor no ar: http://localhost:${PORTA}`));
