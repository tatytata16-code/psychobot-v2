const express = require('express');
const app = express();
__path = process.cwd()
const bodyParser = require("body-parser");
const PORT = process.env.PORT || 3000;
let code = require('./pair');
require('events').EventEmitter.defaultMaxListeners = 500;

// Keep-Alive Configuration
const RENDER_URL = process.env.RENDER_URL; // Set this in Render environment variables
const KEEP_ALIVE_ENABLED = process.env.KEEP_ALIVE === 'true' || process.env.RENDER_URL;
const PING_INTERVAL = 5 * 60 * 1000; // 5 minutes in milliseconds

// WebSocket & QR Dependencies
const WebSocket = require('ws');
const QRCode = require('qrcode');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    makeCacheableSignalKeyStore,
    delay,
    Browsers
} = require("@whiskeysockets/baileys");
const fs = require('fs-extra');
const pino = require('pino');
const http = require('http');

// Health check endpoint (must be before other routes)
app.get('/ping', (req, res) => {
    res.status(200).json({
        status: 'alive',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        service: 'Psycho Bot V2'
    });
});

app.use('/code', code);
app.use('/pair', async (req, res, next) => {
    res.sendFile(__path + '/pair.html')
})
app.use('/qr', async (req, res, next) => {
    res.sendFile(__path + '/qr.html')
})
app.get('/', async (req, res, next) => {
    res.sendFile(__path + '/index.html')
})

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Create HTTP Server
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// WebSocket Handler for QR Code
wss.on('connection', async (ws) => {
    console.log('New WebSocket connection for QR pairing');

    const QR_SESSION_DIR = './auth_info_qr';

    // Send initial status
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'status', message: 'Initializing...' }));
    }

    try {
        if (fs.existsSync(QR_SESSION_DIR)) {
            fs.emptyDirSync(QR_SESSION_DIR);
        }

        const { state, saveCreds } = await useMultiFileAuthState(QR_SESSION_DIR);

        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'status', message: 'Connecting to WhatsApp...' }));
        }

        const sock = makeWASocket({
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "fatal" }).child({ level: "fatal" })),
            },
            printQRInTerminal: false,
            logger: pino({ level: "info" }),
            browser: Browsers.macOS("Desktop"),
            connectTimeoutMs: 60000,
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log('QR Code received from WhatsApp');
                try {
                    const url = await QRCode.toDataURL(qr);
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'qr', qr: url }));
                    }
                } catch (err) {
                    console.error('QR Gen Error:', err);
                }
            }

            if (connection === 'open') {
                console.log('QR Pairing Successful!');
                const user = sock.user.id.split(':')[0];

                if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'connected', user }));
                }

                await delay(2000);
                sock.end();

                try {
                    const MAIN_SESSION_DIR = './session';
                    fs.ensureDirSync(MAIN_SESSION_DIR);
                    await fs.copy(QR_SESSION_DIR, MAIN_SESSION_DIR, { overwrite: true });
                    console.log('Session credentials moved to ./session');
                    fs.removeSync(QR_SESSION_DIR);
                } catch (err) {
                    console.error('Error moving credentials:', err);
                }
            }
        });

        ws.on('close', () => {
            console.log('WebSocket closed. Cleaning up QR session...');
            try { sock.end(); } catch { }
        });

    } catch (error) {
        console.error('WS Error:', error);
    }
});

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:` + PORT);

    // Start keep-alive pinger if enabled
    if (KEEP_ALIVE_ENABLED) {
        const url = RENDER_URL || `http://localhost:${PORT}`;
        console.log(`🔄 Keep-Alive enabled. Pinging ${url}/ping every 5 minutes`);

        // Self-ping to keep alive on Render free tier
        setInterval(async () => {
            try {
                const fetch = (await import('node-fetch')).default;
                const response = await fetch(`${url}/ping`);
                const data = await response.json();
                console.log(`✅ Keep-Alive ping successful: ${data.status} | Uptime: ${Math.floor(data.uptime)}s`);
            } catch (error) {
                console.error('❌ Keep-Alive ping failed:', error.message);
            }
        }, PING_INTERVAL);

        console.log('✅ Keep-Alive service started');
    } else {
        console.log('ℹ️  Keep-Alive disabled (set RENDER_URL or KEEP_ALIVE=true to enable)');
    }
})

// Start Bot Logic
require('./bot');

module.exports = app
