const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs-extra');
const path = require('path');

module.exports = {
    name: 'transcript',
    description: 'Transcrit une note vocale ou un fichier audio en texte. Répondez à un audio avec !transcript.',
    adminOnly: false,
    run: async ({ sock, msg, replyWithTag }) => {
        try {
            const remoteJid = msg.key.remoteJid;
            const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

            // Check if it is an audio message (voice note or audio file)
            const audioMsg = quotedMsg?.audioMessage;

            if (!audioMsg) {
                return replyWithTag(sock, remoteJid, msg, "❌ Veuillez répondre à une note vocale ou un fichier audio avec cette commande.");
            }

            await replyWithTag(sock, remoteJid, msg, "🔄 Transcription en cours (Whisper AI)...");

            // Download audio
            const stream = await downloadContentFromMessage(audioMsg, 'audio');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }

            // Prepare Form Data for Whisper API (using a public provider)
            // Using api.vreden.my.id as they often have reliable STT
            const form = new FormData();
            form.append('file', buffer, { filename: 'audio.mp3', contentType: 'audio/mpeg' });

            // Using guruapi or agatz as fallbacks
            try {
                const res = await axios.post('https://api.vreden.my.id/api/stt', form, {
                    headers: { ...form.getHeaders() }
                });

                const transcript = res.data.result || res.data.text;

                if (!transcript) throw new Error("Format de réponse inconnu");

                const responseText = `📝 *Transcription Audio*\n\n${transcript}`;
                await sock.sendMessage(remoteJid, { text: responseText }, { quoted: msg });

            } catch (err) {
                // Fallback attempt with GuruAPI
                console.log("Primary STT failed, trying fallback...");
                const form2 = new FormData();
                form2.append('audio', buffer, { filename: 'audio.mp3', contentType: 'audio/mpeg' });

                const res2 = await axios.post('https://guruapi.tech/api/stt', form2, {
                    headers: { ...form2.getHeaders() }
                });

                const transcript2 = res2.data.result;
                if (!transcript2) throw new Error("Saturation STT");

                await sock.sendMessage(remoteJid, { text: `📝 *Transcription Audio*\n\n${transcript2}` }, { quoted: msg });
            }

        } catch (err) {
            console.error('Transcription Error:', err);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Impossible de transcrire l'audio. L'IA est peut-être saturée ou le format est invalide.");
        }
    }
};
