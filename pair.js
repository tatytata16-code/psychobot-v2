const express = require('express');
const fs = require('fs-extra');
const path = require('path');
let router = express.Router();
const pino = require("pino");
const { Boom } = require("@hapi/boom");
const MESSAGE = process.env.MESSAGE || `*SESSION GÉNÉRÉE AVEC SUCCÈS* ✅\n\n*Psycho Bot V2 est maintenant prêt à l'emploi!*`;

const {
    default: makeWASocket,
    useMultiFileAuthState,
    delay,
    makeCacheableSignalKeyStore,
    Browsers,
    DisconnectReason,
    fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys");

router.get('/', async (req, res) => {
    let num = req.query.number;
    if (!num) {
        return res.status(400).send({ error: "Phone number is required." });
    }

    num = num.replace(/[^0-9]/g, '');
    if (!num || num.length < 8) {
        return res.status(400).send({ error: "Invalid phone number format." });
    }

    console.log(`📱 [Pairing] Request received for phone number: ${num}`);

    // Set global flag to prevent index.js from restarting startBot while pairing is active
    global.isPairing = true;

    // Terminate any unauthenticated QR socket running in index.js to prevent conflict
    if (global.sock && !global.sock.user) {
        console.log("🛑 [Pairing] Closing background QR socket in index.js to prevent pairing conflicts...");
        try {
            global.sock.ev.removeAllListeners("connection.update");
            global.sock.ws?.close();
            global.sock.end();
        } catch (e) {}
        global.sock = null;
    }

    const tempAuthFolder = path.join(__dirname, 'auth_info_baileys');

    // Clean temp auth folder before starting a new pairing request
    try {
        await fs.emptyDir(tempAuthFolder);
    } catch (e) {}

    try {
        const { state, saveCreds } = await useMultiFileAuthState(tempAuthFolder);
        const logger = pino({ level: "fatal" });

        let version;
        try {
            const fetchResult = await fetchLatestBaileysVersion();
            version = fetchResult.version;
            console.log(`📦 [Pairing] Using fetched WA version: ${version}`);
        } catch (e) {
            version = [2, 3000, 1043857760];
            console.log(`⚠️ [Pairing] Version fetch failed, using fallback: ${version}`);
        }

        let Smd = makeWASocket({
            version,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger),
            },
            printQRInTerminal: false,
            logger: logger,
            browser: Browsers.ubuntu("Chrome"),
            connectTimeoutMs: 120000,
            defaultQueryTimeoutMs: 0,
            keepAliveIntervalMs: 30000,
            qrTimeout: 180000,
            syncFullHistory: false,
            shouldSyncHistoryMessage: () => false,
            shouldIgnoreJid: (jid) => jid?.includes('@newsletter') || jid === 'status@broadcast'
        });

        if (!Smd.authState.creds.registered) {
            await delay(1500);
            console.log(`⏳ [Pairing] Requesting pairing code from WhatsApp servers for ${num}...`);
            const rawCode = await Smd.requestPairingCode(num);
            const code = rawCode?.match(/.{1,4}/g)?.join("-") || rawCode;
            console.log(`✅ [Pairing] Pairing code generated successfully: ${code}`);
            if (!res.headersSent) {
                res.send({ code });
            }
        }

        Smd.ev.on('creds.update', async (update) => {
            await saveCreds(update);
            console.log("💾 [Pairing] Credentials updated!");
        });

        Smd.ev.on("connection.update", async (s) => {
            const { connection, lastDisconnect, qr } = s;

            if (connection) {
                console.log(`📡 [Pairing Socket Status]: ${connection}`);
            }

            if (connection === "open") {
                console.log("🎉 [Pairing Socket] Connected! Saving session...");
                try {
                    await delay(2000);

                    const sessionFolder = path.join(__dirname, 'session');
                    await fs.ensureDir(sessionFolder);

                    const tempCreds = path.join(tempAuthFolder, 'creds.json');
                    if (fs.existsSync(tempCreds)) {
                        await fs.copy(tempCreds, path.join(sessionFolder, 'creds.json'));
                        await fs.copy(tempCreds, path.join(__dirname, 'creds.json'));
                    }

                    await fs.copy(tempAuthFolder, sessionFolder);

                    let user = Smd.user.id;
                    await Smd.sendMessage(user, { text: MESSAGE });

                    console.log("✅ [Pairing] Session paired and saved successfully!");

                    await delay(1500);
                    try { await fs.emptyDir(tempAuthFolder); } catch (e) {}
                    
                    // Close pairing socket cleanly so index.js can take over the session
                    try { Smd.ws.close(); } catch (e) {}

                    // Restart process to allow index.js to initialize main bot with saved credentials
                    setTimeout(() => {
                        console.log("🔄 Process restarting to load new session...");
                        process.exit(0);
                    }, 1000);

                } catch (e) {
                    console.error("❌ Error during session saving: ", e);
                }
            }

            if (connection === "close") {
                let reason = new Boom(lastDisconnect?.error)?.output.statusCode;
                let errMsg = lastDisconnect?.error?.message || 'Unknown error';
                console.log(`❌ [Pairing Socket] Connection closed. Reason: ${reason} (${errMsg})`);
                if (reason !== DisconnectReason.loggedOut) {
                    global.isPairing = false;
                }
            }
        });

    } catch (err) {
        console.error("❌ Error generating pairing code: ", err);
        global.isPairing = false;
        try { await fs.emptyDir(tempAuthFolder); } catch (e) {}
        if (!res.headersSent) {
            res.status(500).send({ error: "Failed to generate pairing code. Please try again." });
        }
    }
});

module.exports = router;