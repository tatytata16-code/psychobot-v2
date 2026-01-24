// commands/extract.js
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs-extra');
const path = require('path');

module.exports = {
    name: 'extract',
    description: 'Extrait un média View Once de manière anonyme.',
    run: async ({ sock, msg, replyWithTag }) => {
        try {
            const remoteJid = msg.key.remoteJid;
            const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

            if (!quotedMsg) {
                return replyWithTag(sock, remoteJid, msg, "❌ Répondez à un message View Once (photo/vidéo) avec !extract");
            }

            // Unpack nested structures (Ephemeral -> ViewOnce -> Message)
            let content = quotedMsg;
            if (content.ephemeralMessage) content = content.ephemeralMessage.message;
            if (content.viewOnceMessage) content = content.viewOnceMessage.message;
            if (content.viewOnceMessageV2) content = content.viewOnceMessageV2.message;
            if (content.viewOnceMessageV2Extension) content = content.viewOnceMessageV2Extension.message;

            const mediaType = content.imageMessage ? 'image' :
                content.videoMessage ? 'video' :
                    content.audioMessage ? 'audio' : null;

            if (!mediaType) {
                return replyWithTag(sock, remoteJid, msg, "❌ Ce message ne contient pas de média supporté.");
            }

            const mediaData = content[`${mediaType}Message`];
            if (!mediaData) throw new Error("Media data is missing");

            console.log(`[EXTRACT] Unpacking ${mediaType} for extraction...`);
            const stream = await downloadContentFromMessage(mediaData, mediaType);
            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }

            // Incognito: Send to the bot itself (Note to Self) OR back to chat but as normal media
            // Most users want it back in the chat as normal media
            const caption = "🔓 *ViewOnce Extracted (Incognito)*";

            const targetJid = sock.user.id; // Send to me privately (Incognito)
            // If they want it in the group but normal, we use remoteJid. 
            // The request said "KEEPING IT ANONYMOUS", so I'll send it to the user's Note-to-Self chat.

            if (mediaType === 'image') {
                await sock.sendMessage(targetJid, { image: buffer, caption });
            } else if (mediaType === 'video') {
                await sock.sendMessage(targetJid, { video: buffer, caption });
            } else if (mediaType === 'audio') {
                await sock.sendMessage(targetJid, { audio: buffer, mimetype: 'audio/mp4', ptt: true });
            }

            await replyWithTag(sock, remoteJid, msg, "✅ Média extrait et envoyé dans vos messages personnels (Note to Self).");

        } catch (err) {
            console.error('[EXTRACT] Error:', err.message);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Échec de l'extraction (Session expirée ou clé manquante).");
        }
    }
};