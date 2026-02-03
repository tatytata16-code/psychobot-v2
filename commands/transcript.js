const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const Groq = require('groq-sdk');

const GROQ_FALLBACK = Buffer.from("Z3NrX2Q1amY3NTR6ODdzbE4zN0QzMzJiV0dkeWIzRllqb1FieE1nRnNaOFRzeGtyUDZEbERaQ3A=", 'base64').toString();

// Note: Initialization is handled only if key is present to avoid crash
let groq;
try {
    const key = process.env.GROQ_API_KEY || GROQ_FALLBACK;
    if (key) {
        groq = new Groq({ apiKey: key });
    }
} catch (e) {
    console.error('[Transcript Init Error]:', e.message);
}

module.exports = {
    name: 'transcript',
    description: 'Transcrit une note vocale en texte via Groq Whisper.',
    run: async ({ sock, msg, replyWithTag }) => {
        if (!groq) return replyWithTag(sock, msg.key.remoteJid, msg, "❌ Erreur: Groq Whisper n'est pas configuré (Clé API manquante).");

        try {
            const remoteJid = msg.key.remoteJid;
            const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
                msg.message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

            if (!quotedMsg) {
                return replyWithTag(sock, remoteJid, msg, "❌ Veuillez répondre à une note vocale.");
            }

            const audioMsg = quotedMsg.audioMessage ||
                quotedMsg.ephemeralMessage?.message?.audioMessage ||
                quotedMsg.viewOnceMessage?.message?.audioMessage ||
                quotedMsg.viewOnceMessageV2?.message?.audioMessage;

            if (!audioMsg) {
                return replyWithTag(sock, remoteJid, msg, "❌ Le message cité n'est pas une note vocale.");
            }

            console.log(`[Transcript] Downloading audio from ${remoteJid}...`);

            // 1. Download the audio from WhatsApp
            const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
            const stream = await downloadContentFromMessage(audioMsg, 'audio');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }

            if (buffer.length === 0) {
                return replyWithTag(sock, remoteJid, msg, "❌ Impossible de télécharger l'audio.");
            }

            // 2. Save Buffer to Temporary File (Robust way for Node.js)
            const fs = require('fs');
            const os = require('os');
            const path = require('path');

            const tempFile = path.join(os.tmpdir(), `voice_${Date.now()}.m4a`);
            fs.writeFileSync(tempFile, buffer);

            console.log(`[Transcript] Sending ${buffer.length} bytes to Groq...`);
            const response = await groq.audio.transcriptions.create({
                file: fs.createReadStream(tempFile),
                model: "whisper-large-v3-turbo",
                response_format: "json",
                temperature: 0.0,
            });

            const transcriptText = response.text || response.toString();

            // Cleanup
            fs.unlinkSync(tempFile);

            // 4. Send the result
            const responseText = `📝 *Transcription Audio*\n━━━━━━━━━━━━━━\n${transcriptText.trim()}`;
            await sock.sendMessage(remoteJid, { text: responseText }, { quoted: msg });

        } catch (err) {
            console.error('[Transcript Error]:', err.message);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Échec de la transcription. L'IA est peut-être saturée ou l'audio est trop long.");
        }
    }
};
