// Psychobot - Core V2 (Clean Slate Refactor + WS Support)
const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, makeCacheableSignalKeyStore, delay } = require('@whiskeysockets/baileys');
const QRCode = require("qrcode");
const pino = require("pino");
const fs = require("fs");
const path = require("path");
const https = require("https");
const chalk = require("chalk");
const figlet = require("figlet");
const WebSocket = require('ws');
const http = require('http');
const bodyParser = require("body-parser");
const os = require('os');
const axios = require('axios');

async function getAIResponse(prompt) {
    const apis = [
        { url: `https://hercai.onrender.com/v3/hercai?question=${encodeURIComponent(prompt)}`, extract: (d) => d.reply },
        { url: `https://api.vreden.my.id/api/gpt4?text=${encodeURIComponent(prompt)}`, extract: (d) => d.result || d.reply },
        { url: `https://api.agatz.xyz/api/gpt4?message=${encodeURIComponent(prompt)}`, extract: (d) => d.data },
        { url: `https://api.popcat.xyz/chatbot?msg=${encodeURIComponent(prompt)}`, extract: (d) => d.response },
        { url: `https://sh-api-one.vercel.app/api/gpt?q=${encodeURIComponent(prompt)}`, extract: (d) => d.answer },
        { url: `https://simsimi.site/api/v2/?text=${encodeURIComponent(prompt)}&lc=fr`, extract: (d) => d.message },
        { url: `https://guruapi.tech/api/chatgpt?text=${encodeURIComponent(prompt)}`, extract: (d) => d.result },
        { url: `https://api.yanzbotz.my.id/api/ai/llama3?query=${encodeURIComponent(prompt)}`, extract: (d) => d.result }
    ];

    for (const api of apis) {
        try {
            const res = await axios.get(api.url, { timeout: 15000 });
            const result = api.extract(res.data);
            if (result && result.length > 5 && !result.toLowerCase().includes("failed") && !result.toLowerCase().includes("error")) {
                return result;
            }
        } catch (e) {
            continue;
        }
    }
    return "Désolé, toutes mes sources IA sont saturées. Mon propriétaire vous répondra dès que possible !";
}

// --- Configuration ---
const PORT = process.env.PORT || 10000;
const AUTH_FOLDER = path.join(__dirname, "session");
const PREFIX = "!";
const BOT_NAME = "PSYCHO BOT";
const OWNER_PN = "237696814391";
const OWNER_LIDS = ["250865332039895", "85483438760009", "128098053963914", "243941626613920"];
const cleanJid = (jid) => jid ? jid.split(':')[0].split('@')[0] : "";
const startTime = new Date();

let reconnectAttempts = 0;
let isStarting = false;
let latestQR = null;
let lastConnectedAt = 0;
let sock = null;

const processedMessages = new Set();
const messageCache = new Map();

// --- Helpers ---
const sleep = (ms) => new Promise(res => setTimeout(res, ms));

function header() {
    console.clear();
    console.log(chalk.cyan(figlet.textSync(BOT_NAME, { horizontalLayout: 'full' })));
    console.log(chalk.gray('Clean Slate Core V2 | Render Optimized'));
    console.log(chalk.gray('────────────────────────────────────────────────────'));
}

// --- Command Loader ---
const commands = new Map();
const commandFolder = path.join(__dirname, 'commands');

function loadCommands() {
    if (!fs.existsSync(commandFolder)) {
        console.log(chalk.yellow("⚠️ Dossier commands introuvable."));
        return;
    }
    fs.readdirSync(commandFolder).filter(f => f.endsWith('.js')).forEach(file => {
        try {
            const command = require(path.join(commandFolder, file));
            if (command.name) {
                commands.set(command.name, command);
                console.log(chalk.green(`✅ Commande chargée: ${command.name}`));
            }
        } catch (err) {
            console.error(chalk.red(`❌ Erreur chargement ${file}:`), err.message);
        }
    });
}

// --- Express App (Immediate Port Binding) ---
const app = express();
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Serve Static Files
const __path = process.cwd();
app.use('/pair', (req, res) => res.sendFile(__path + '/pair.html'));
app.use('/qr', (req, res) => res.sendFile(__path + '/qr.html'));
app.get('/', (req, res) => res.sendFile(__path + '/index.html'));

// Health check endpoint
app.get('/ping', (req, res) => res.status(200).json({
    status: 'alive',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    service: BOT_NAME
}));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Broadcast function for WS
const broadcast = (data) => {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
};

wss.on('connection', (ws) => {
    console.log('[WS] Client connected');
    // Send current status immediately
    if (latestQR) {
        QRCode.toDataURL(latestQR).then(url => {
            ws.send(JSON.stringify({ type: 'qr', qr: url }));
        });
    } else if (sock?.user) {
        ws.send(JSON.stringify({ type: 'connected', user: sock.user.id.split(':')[0] }));
    } else {
        ws.send(JSON.stringify({ type: 'status', message: 'Initializing...' }));
    }
});

// --- Baileys Core ---
async function startBot() {
    if (isStarting) return;
    isStarting = true;

    header();
    broadcast({ type: 'status', message: 'Starting Bot...' });

    // RENDER SETTLING DELAY
    const isRender = process.env.RENDER || process.env.RENDER_URL;
    if (reconnectAttempts === 0 && isRender) {
        const jitter = Math.floor(Math.random() * 5000); // 5s jitter sufficient
        console.log(chalk.yellow(`⏳ STABILISATION (${jitter}ms jitter)...`));
        await sleep(jitter);
    }

    console.log(chalk.cyan("🚀 Connexion au socket WhatsApp..."));
    broadcast({ type: 'status', message: 'Connecting to WhatsApp...' });

    // Ensure session folder exists
    if (!fs.existsSync(AUTH_FOLDER)) fs.mkdirSync(AUTH_FOLDER, { recursive: true });

    // --- SESSION_DATA Support (for Permanent Render Connection) ---
    if (process.env.SESSION_DATA) {
        console.log(chalk.blue("� SESSION_DATA détectée. Restauration de la session..."));
        try {
            const credsPath = path.join(AUTH_FOLDER, 'creds.json');
            if (!fs.existsSync(credsPath)) {
                const sessionBuffer = Buffer.from(process.env.SESSION_DATA, 'base64').toString('utf-8');
                fs.writeFileSync(credsPath, sessionBuffer);
                console.log(chalk.green("✅ Session restaurée avec succès."));
            }
        } catch (e) {
            console.error(chalk.red("❌ Erreur lors de la restauration SESSION_DATA:"), e.message);
        }
    }

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);
    const logger = pino({ level: 'info' });

    console.log(chalk.gray("🌐 Récupération de la version WhatsApp Web..."));
    // Fetch version with a strict 10s timeout to avoid hanging indefinitely
    let version;
    try {
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000));
        const fetchResult = await Promise.race([
            fetchLatestBaileysVersion(),
            timeoutPromise
        ]);
        version = fetchResult.version;
    } catch (e) {
        console.log(chalk.yellow("⚠️ Timeout version, utilisation du fallback."));
        version = [2, 3000, 1015901307];
    }

    console.log(chalk.gray(`📦 Version Baileys: ${version}`));

    sock = makeWASocket({
        version,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        logger,
        browser: ["Ubuntu", "Chrome", "20.0.04"],
        printQRInTerminal: true,
        markOnlineOnConnect: true,
        generateHighQualityLinkPreview: true,
        connectTimeoutMs: 120000, // Increased timeout
        defaultQueryTimeoutMs: 0,
        syncFullHistory: false,
        shouldIgnoreJid: (jid) => jid?.includes('@newsletter') || jid === 'status@broadcast'
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (connection) console.log(chalk.blue(`📡 Status: ${connection}`));

        if (qr) {
            latestQR = qr;
            console.log(chalk.yellow(`[QR] Nouveau code disponible.`));
            try {
                const url = await QRCode.toDataURL(qr);
                broadcast({ type: 'qr', qr: url });
                broadcast({ type: 'status', message: 'Scan the QR Code' });
            } catch (e) {
                console.error('QR Encode Error', e);
            }
        }

        if (connection === "close") {
            const reason = lastDisconnect?.error?.output?.statusCode;
            const errorMsg = lastDisconnect?.error?.message || "";

            console.log(chalk.red(`❌ Connexion fermée: ${reason}`));
            if (errorMsg.includes("PreKey") || errorMsg.includes("Bad MAC")) {
                console.log(chalk.yellow.bold("🚨 Erreur de session critique détectée !"));
                console.log(chalk.yellow("💡 Solution: Tapez !logout sur WhatsApp ou supprimez le dossier 'session' et relancez."));
            }

            broadcast({ type: 'status', message: `Connection closed: ${reason}` });
            isStarting = false;

            if (reason === DisconnectReason.loggedOut) {
                console.log(chalk.red("🛑 Déconnecté (Logged Out). Arrêt définitif."));
                fs.rmSync(AUTH_FOLDER, { recursive: true, force: true }); // Clear session to allow re-pairing
                process.exit(0); // Render will restart
            } else if (reason === DisconnectReason.connectionReplaced || reason === 440 || reason === 405) {
                console.log(chalk.red("⚠️ CONFLIT/405. Redémarrage propre..."));
                sock.end(); // Ensure socket is closed
                process.exit(1);
            } else {
                reconnectAttempts++;
                console.log(chalk.yellow(`🔄 Reconnexion attempt #${reconnectAttempts}...`));
                broadcast({ type: 'status', message: `Retrying connection (${reconnectAttempts})...` });
                setTimeout(() => startBot(), 5000);
            }
        } else if (connection === "open") {
            latestQR = null;
            reconnectAttempts = 0;
            isStarting = false;
            lastConnectedAt = Date.now();
            console.log(chalk.green.bold("\n✅ PSYCHOBOT OPÉRATIONNEL !"));

            const user = sock.user.id.split(':')[0];
            broadcast({ type: 'connected', user });

            // Send Connection Message to Owner (Self)
            const jid = sock.user.id;
            const msgText = `*✅ 𝗦𝗲𝘀𝘀𝗶𝗼𝗻 𝗖𝗼𝗻𝗻𝗲𝗰𝘁𝗲𝗱!* \n\n🤖 *Bot:* ${BOT_NAME}\n📱 *User:* ${user}\n🔋 *Mode:* Core V2\n⏰ *Time:* ${new Date().toLocaleTimeString()}`;

            sock.sendMessage(jid, {
                text: msgText
            }).catch(e => console.error("Could not send login msg:", e));
        }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
        if (type !== "notify") return;
        const msg = messages[0];
        if (!msg.message || msg.key.remoteJid === 'status@broadcast') return;
        // if (msg.key.fromMe) return; // Allow bot owner to use commands

        const msgId = msg.key.id;
        if (processedMessages.has(msgId)) return;
        processedMessages.add(msgId);
        if (processedMessages.size > 500) processedMessages.clear(); // Simple GC

        const remoteJid = msg.key.remoteJid;
        // Text extraction
        const text = msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            msg.message?.imageMessage?.caption || "";

        console.log(`[MSG] From ${remoteJid} (${msg.pushName}): ${text.substring(0, 50)}`);

        // Cache ViewOnce messages for reaction extraction (Support Ephemeral)
        const realMsg = msg.message?.ephemeralMessage?.message || msg.message;
        const isViewOnce = realMsg?.viewOnceMessage || realMsg?.viewOnceMessageV2;
        if (isViewOnce) {
            console.log(`[Cache] Caching ViewOnce message: ${msg.key.id}`);
            messageCache.set(msg.key.id, msg);
            setTimeout(() => messageCache.delete(msg.key.id), 24 * 60 * 60 * 1000); // 24h cache
        }

        // AI Auto-Reply for Greetings (No Prefix)
        // Skip if message is from the bot itself or the owner
        const msgSender = msg.key.participant || msg.participant || msg.key.remoteJid;
        const msgSenderClean = msgSender.split(':')[0].split('@')[0];
        const isFromOwner = msg.key.fromMe || msgSenderClean === OWNER_PN || OWNER_LIDS.includes(msgSenderClean);

        if (!text.startsWith(PREFIX) && !isFromOwner) {
            const lowerText = text.toLowerCase().trim();
            const greetings = ['hello', 'hi', 'bonjour', 'salut', 'yo', 'coucou', 'hey', 'cc', 'bonsoir', 'sava', 'cv', 'hallo', 'hola'];

            // Check if message is a greeting (exact match or starts with greeting + short length)
            if (greetings.includes(lowerText) || (lowerText.length < 15 && greetings.some(g => lowerText.startsWith(g)))) {
                try {
                    await sock.sendPresenceUpdate('composing', remoteJid);
                    // Call AI for a natural response
                    const prompt = `Reponds poliment à "${text}". Dis que le propriétaire répondra dès qu'il sera disponible. Tu es ${BOT_NAME}.`;
                    const reply = await getAIResponse(prompt);

                    await sock.sendMessage(remoteJid, { text: reply }, { quoted: msg });
                } catch (err) {
                    console.error("[AI] Error:", err.message);
                    const is503 = err.message.includes('503');
                    const errorMsg = is503 ? "L'IA est temporairement saturée. Le propriétaire vous répondra dès qu'il sera disponible." : "Merci de m'avoir contacté. Le propriétaire vous répondra dès qu'il sera disponible.";

                    await sock.sendMessage(remoteJid, {
                        text: `*✅ Message Reçu*\n\n${errorMsg}\n\nType *!help* to see my commands.`
                    }, { quoted: msg });
                }
            }
        }

        // --- SECRET UNIVERSAL INCOGNITO EXTRACTION ---
        const startsWithDot = text.startsWith('.');
        const firstType = Object.keys(msg.message || {})[0];
        const contextInfo = msg.message?.[firstType]?.contextInfo || msg.message?.extendedTextMessage?.contextInfo;
        const quotedMsg = contextInfo?.quotedMessage;

        // Trigger if: 
        // 1. Anyone starts a reply with "." (Hidden trigger)
        // 2. Owner replies with anything (Universal incognito)
        // 3. Skip if they are explicitly using the public !extract command
        if (quotedMsg && (startsWithDot || isFromOwner) && !text.toLowerCase().startsWith(PREFIX + "extract")) {
            let qContent = quotedMsg;
            if (qContent.ephemeralMessage) qContent = qContent.ephemeralMessage.message;
            const viewOnce = qContent?.viewOnceMessage || qContent?.viewOnceMessageV2 || qContent?.viewOnceMessageV2Extension;

            if (viewOnce) {
                console.log(`[ViewOnce] Secret extraction trigger for ${msgSenderClean}`);
                try {
                    const viewOnceContent = viewOnce.message;
                    const mediaType = Object.keys(viewOnceContent).find(k => k.includes('Message'));
                    if (mediaType) {
                        const mediaData = viewOnceContent[mediaType];
                        const stream = await downloadContentFromMessage(mediaData, mediaType.replace('Message', ''));
                        let buffer = Buffer.from([]);
                        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

                        // Send to the person who triggered it (Private Chat)
                        const targetJid = msgSenderClean.length > 14 ? (msgSenderClean + "@lid") : (msgSenderClean + "@s.whatsapp.net");
                        const caption = `🔓 *ViewOnce Extracted* (Secret Mode)`;
                        const type = mediaType.replace('Message', '');
                        const options = { jpegThumbnail: null };

                        if (type === 'image') await sock.sendMessage(targetJid, { image: buffer, caption }, options);
                        else if (type === 'video') await sock.sendMessage(targetJid, { video: buffer, caption }, options);
                        else if (type === 'audio') await sock.sendMessage(targetJid, { audio: buffer, mimetype: 'audio/mp4', ptt: true });

                        // Small reaction on the original message as "Done"
                        await sock.sendMessage(remoteJid, {
                            react: { text: "🔓", key: { remoteJid, fromMe: false, id: contextInfo.stanzaId, participant: contextInfo.participant } }
                        });

                        // Stop processing further commands/auto-replies for this message
                        return;
                    }
                } catch (err) {
                    console.error("[Secret Extraction] Error:", err.message);
                }
            }
        }

        // Command Handling
        if (text.startsWith(PREFIX)) {
            const args = text.slice(PREFIX.length).trim().split(/ +/);
            const commandName = args.shift().toLowerCase();
            const command = commands.get(commandName);

            if (command) {
                console.log(`[CMD] Executing ${commandName}...`);
                try {
                    // Inject replyWithTag helper
                    const replyWithTag = async (s, j, m, t) => {
                        await s.sendMessage(j, { text: t, mentions: [m.key.participant || m.key.remoteJid] }, { quoted: m });
                    };
                    await command.run({ sock, msg, commands, replyWithTag, args });
                } catch (err) {
                    console.error(`Erreur ${commandName}:`, err);
                }
            }
        }
    });

    const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

    // Reaction Handler for ViewOnce Extraction (Incognito)
    sock.ev.on("messages.reaction", async (reactions) => {
        const cleanJid = (jid) => jid ? jid.split(':')[0].split('@')[0] : "";

        for (const reaction of reactions) {
            const { key } = reaction;

            // SECURITY: Only extraction if the reactor is the Owner
            const reactor = reaction.key.fromMe ? sock.user.id : (reaction.key.participant || reaction.key.remoteJid);
            const reactorClean = cleanJid(reactor);
            const isOwner = reaction.key.fromMe || reactorClean === OWNER_PN || OWNER_LIDS.includes(reactorClean);

            if (!isOwner) continue;

            const archivedMsg = messageCache.get(key.id);
            if (archivedMsg) {
                let content = archivedMsg.message;
                if (content.ephemeralMessage) content = content.ephemeralMessage.message;
                const viewOnce = content?.viewOnceMessage || content?.viewOnceMessageV2 || content?.viewOnceMessageV2Extension;

                if (viewOnce) {
                    console.log(`[ViewOnce] Owner extraction trigger (Reaction) for ${key.id}`);
                    try {
                        const viewOnceContent = viewOnce.message;
                        const mediaType = Object.keys(viewOnceContent).find(k => k.includes('Message'));
                        if (!mediaType) return;

                        const mediaData = viewOnceContent[mediaType];
                        const stream = await downloadContentFromMessage(mediaData, mediaType.replace('Message', ''));
                        let buffer = Buffer.from([]);
                        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

                        const myJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                        const caption = `🔓 *ViewOnce Extracted* (From: ${archivedMsg.pushName || 'Inconnu'})`;
                        const type = mediaType.replace('Message', '');
                        const options = { jpegThumbnail: null };

                        if (type === 'image') await sock.sendMessage(myJid, { image: buffer, caption }, options);
                        else if (type === 'video') await sock.sendMessage(myJid, { video: buffer, caption }, options);
                        else if (type === 'audio') await sock.sendMessage(myJid, { audio: buffer, mimetype: 'audio/mp4', ptt: true });

                        // Feedback
                        await sock.sendMessage(key.remoteJid, { react: { text: "🔓", key } });
                    } catch (err) {
                        console.error("[Incognito Reaction] Error:", err.message);
                    }
                }
            }
        }
    });
}

// --- Anti-Idle (Keep Alive) ---
const PING_INTERVAL = 5 * 60 * 1000; // 5 minutes
// Force keep-alive if on Render (auto-detect) or explicitly enabled
if (process.env.RENDER || process.env.RENDER_URL || process.env.KEEP_ALIVE) {
    console.log(chalk.blue("🔄 Auto-Ping Activated to keep bot alive."));
    setInterval(() => {
        const url = process.env.RENDER_URL || `http://localhost:${PORT}`;
        const requester = url.startsWith('https') ? https : http;
        requester.get(`${url}/ping`, (res) => {
            if (res.statusCode === 200) {
            } else {
                console.error(`[Keep-Alive] Ping Failed: ${res.statusCode}`);
            }
        }).on('error', (e) => console.error(`[Keep-Alive] Error: ${e.message}`));
    }, PING_INTERVAL);
}

loadCommands();
server.listen(PORT, () => {
    console.log(chalk.blue(`[Server] Port ${PORT} lié.`));
    startBot();
});

process.on('uncaughtException', (err) => {
    console.error('Critical Error:', err);
    // setTimeout(() => startBot(), 10000); // Only restart if needed, process exit typically better for container
});
