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

    num = num.replace(/[^0-9]/g, '').trim();
    if (!num || num.length < 8) {
        return res.status(400).send({ error: "Invalid phone number format." });
    }

    console.log(`📱 [Pairing] Request received for phone number: ${num}`);

    // Set global flag to prevent index.js from restarting startBot while pairing is active
    global.isPairing = true;

    // Terminate any unauthenticated QR socket running in index.js to prevent conflict
    if (global.sock) {
        console.log("🛑 [Pairing] Closing background QR socket in index.js to prevent pairing conflicts...");
        try {
            global.sock.ev.removeAllListeners("connection.update");
            global.sock.ev.removeAllListeners("creds.update");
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
            browser: ["Ubuntu", "Chrome", "20.0.04"],
            connectTimeoutMs: 180000,
            defaultQueryTimeoutMs: 0,
            keepAliveIntervalMs: 10000,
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

        let isSaved = false;
        const saveAndExit = async (source) => {
            if (isSaved) return;
            isSaved = true;
            console.log(`🎉 [Pairing] Session established via ${source}! Saving session...`);
            try {
                await delay(1500);

                const sessionFolder = path.join(__dirname, 'session');
                await fs.ensureDir(sessionFolder);

                const tempCreds = path.join(tempAuthFolder, 'creds.json');
                if (fs.existsSync(tempCreds)) {
                    await fs.copy(tempCreds, path.join(sessionFolder, 'creds.json'));
                    await fs.copy(tempCreds, path.join(__dirname, 'creds.json'));
                }

                await fs.copy(tempAuthFolder, sessionFolder);
                console.log("✅ [Pairing] Session saved to ./session folder!");

                try {
                    if (Smd.user?.id) {
                        await Smd.sendMessage(Smd.user.id, { text: MESSAGE });
                    }
                } catch (e) {}

                await delay(1000);
                try { await fs.emptyDir(tempAuthFolder); } catch (e) {}
                try { Smd.ws.close(); } catch (e) {}

                setTimeout(() => {
                    console.log("🔄 Process restarting to launch main bot with saved session...");
                    process.exit(0);
                }, 1000);
            } catch (e) {
                console.error("❌ Error during session saving: ", e);
            }
        };

        Smd.ev.on('creds.update', async (update) => {
            await saveCreds(update);
            console.log("💾 [Pairing] Credentials updated!");

            // Only save when the device is fully registered after pairing code confirmation
            if (state.creds.me?.id && state.creds.registered) {
                console.log(`🆔 [Pairing] Authenticated & Registered User ID acquired: ${state.creds.me.id}`);
                await saveAndExit("creds.update (registered)");
            }
        });

        Smd.ev.on("connection.update", async (s) => {
            const { connection, lastDisconnect, isNewLogin } = s;

            if (connection) {
                console.log(`📡 [Pairing Socket Status]: ${connection}`);
            }

            if (connection === "open" || isNewLogin) {
                await saveAndExit(`connection update (${connection || 'isNewLogin'})`);
            }

            if (connection === "close") {
                let reason = new Boom(lastDisconnect?.error)?.output.statusCode;
                let errMsg = lastDisconnect?.error?.message || 'Unknown error';
                console.log(`❌ [Pairing Socket] Connection closed. Reason: ${reason} (${errMsg})`);
                
                // If credentials were fully registered before connection closed, save session
                if (state.creds.me?.id && state.creds.registered) {
                    await saveAndExit("connection close with registered credentials");
                } else if (reason !== DisconnectReason.loggedOut) {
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