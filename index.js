const mineflayer = require('mineflayer');

const CONFIG = {
  host: 'sus-mc.mcsh.gg',
  port: 25565,
  version: false,
  password: 'sussmpbot',
  staggerMs: 4000, // Velocity rate-limit yememek için 4'er sn arayla girer
  bots: [
    { username: 'Bot1', targetServer: 'lobby', listIntervalMs: 10 * 60 * 1000 },
    { username: 'Bot2', targetServer: 'lobby', listIntervalMs: 10 * 60 * 1000 },
    { username: 'Bot3', targetServer: 'lobby', listIntervalMs: 10 * 60 * 1000 },
    { username: 'Bot4', targetServer: 'survival', listIntervalMs: 10 * 60 * 1000 },
    { username: 'Bot5', targetServer: 'survival', listIntervalMs: 10 * 60 * 1000 },
    { username: 'Bot6', targetServer: 'survival', listIntervalMs: 10 * 60 * 1000 },
  ],
  reconnectDelayMs: 10000,
  authTimeoutMs: 8000,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const activeBots = [];

function startBot(profile, delayMs = 0) {
  let bot = null;
  let listTimer = null;
  let reconnectTimer = null;
  let authDone = false;
  let switched = false;
  let shuttingDown = false;

  const cleanup = () => {
    if (listTimer) { clearInterval(listTimer); listTimer = null; }
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  };

  const reconnect = (reason) => {
    if (shuttingDown || reconnectTimer) return;
    cleanup();
    console.log(`[${profile.username}] Kopuk (${reason}), tekrar bağlanıyor...`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, CONFIG.reconnectDelayMs);
  };

  const sendServer = () => {
    if (switched || shuttingDown || !profile.targetServer || !bot?.player) return;
    switched = true;
    setTimeout(() => {
      if (!bot?.player || shuttingDown) return;
      try { bot.chat(`/server ${profile.targetServer}`); } catch (_) {}
    }, 1500);
  };

  function connect() {
    authDone = false;
    switched = false;

    bot = mineflayer.createBot({
      host: CONFIG.host,
      port: CONFIG.port,
      username: profile.username,
      version: CONFIG.version,
      auth: 'offline',
    });

    activeBots.push({
      stop: () => {
        shuttingDown = true;
        cleanup();
        try { bot.quit('restart'); } catch (_) {}
        try { bot._client?.end('restart'); } catch (_) {}
      },
    });

    bot.once('spawn', async () => {
      console.log(`[${profile.username}] Girdi`);
      await sleep(2000);
      if (!authDone && bot?.player) {
        try { bot.chat(`/login ${CONFIG.password}`); } catch (_) {}
      }
      setTimeout(() => {
        if (!switched) sendServer();
      }, CONFIG.authTimeoutMs);

      listTimer = setInterval(() => {
        if (bot?.player) {
          try { bot.chat('/list'); } catch (_) {}
        }
      }, profile.listIntervalMs);
    });

    bot.on('messagestr', (msg) => {
      const m = String(msg || '').toLowerCase();
      if (!m) return;
      if (m.includes('not registered') || m.includes('kayıtlı değil')) {
        if (!authDone) { authDone = true; try { bot.chat(`/register ${CONFIG.password} ${CONFIG.password}`); } catch (_) {} }
      } else if (m.includes('already registered') || m.includes('zaten kayıtlı')) {
        if (!authDone) { authDone = true; try { bot.chat(`/login ${CONFIG.password}`); } catch (_) {} }
      } else if (m.includes('logged in') || m.includes('successful') || m.includes('başarıyla')) {
        authDone = true;
        sendServer();
      }
    });

    bot.on('kicked', (r) => reconnect(`kick:${r}`));
    bot.on('end', (r) => reconnect(r || 'end'));
    bot.on('error', (e) => console.error(`[${profile.username}] ${e.message}`));
  }

  setTimeout(connect, delayMs);
}

CONFIG.bots.forEach((profile, idx) =>
  startBot(profile, idx * CONFIG.staggerMs)
);

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`[RAILWAY] ${sig} alındı, botlar kapatılıyor...`);
    for (const b of activeBots) b.stop();
    setTimeout(() => process.exit(0), 500);
  });
}
