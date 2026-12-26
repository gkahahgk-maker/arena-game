const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');

const username = (process.env.TIKTOK_USER || '').trim().replace('@', '');
const app = express();
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let status = username ? 'جاري الاتصال...' : 'وضع التجربة (بدون حساب)';
const send = (msg) => wss.clients.forEach((c) => c.send(JSON.stringify(msg)));
const setStatus = (text) => { status = text; console.log(text); send({ type: 'status', text }); };
wss.on('connection', (c) => c.send(JSON.stringify({ type: 'status', text: status })));

server.listen(process.env.PORT || 3000, () => console.log('السيرفر شغال'));

function userOf(u) {
  const id = String(u?.displayId || u?.id || 'unknown');
  return { id, name: u?.nickname || id, avatar: u?.avatarThumb?.urlList?.[0] };
}

if (username) {
  const tiktok = new TikTokLiveConnection(username);

  tiktok.on(WebcastEvent.LIKE, (d) => send({ type: 'like', user: userOf(d.user), count: d.count || 1 }));
  tiktok.on(WebcastEvent.GIFT, (d) => {
    // الهدايا المتتالية نحسبها مرة وحدة من تخلص السلسلة
    if (d.gift?.type === 1 && !d.repeatEnd) return;
    send({ type: 'gift', user: userOf(d.user), count: d.repeatCount || 1, diamonds: d.gift?.diamondCount || 1 });
  });
  tiktok.on(WebcastEvent.CHAT, (d) => send({ type: 'join', user: userOf(d.user) }));
  tiktok.on(WebcastEvent.FOLLOW, (d) => send({ type: 'follow', user: userOf(d.user) }));
  tiktok.on(WebcastEvent.SHARE, (d) => send({ type: 'share', user: userOf(d.user) }));
  tiktok.on('error', (e) => console.log('خطأ:', e?.info || e?.message || e));

  const connect = () => tiktok.connect()
    .then(() => setStatus('متصل ببث @' + username))
    .catch((e) => { setStatus('ما گدرت أتصل، أحاول بعد 15 ثانية'); console.log(e.message); setTimeout(connect, 15000); });
  tiktok.on('disconnected', () => { setStatus('انقطع الاتصال، أعيد المحاولة'); setTimeout(connect, 15000); });
  connect();
}
