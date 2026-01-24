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
            if (!mediaData || !mediaData.mediaKey) {
                console.error(`[EXTRACT] Media key missing. Message might be undecryptable.`);
                return replyWithTag(sock, remoteJid, msg, "❌ Impossible de lire le média (Erreur de décryptage).\n\n💡 *Solution:* Utilisez la commande *!logout* et rescannez le QR code pour synchroniser votre session.");
            }

            console.log(`[EXTRACT] Unpacking ${mediaType} for extraction...`);
            const stream = await downloadContentFromMessage(mediaData, mediaType);
            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }

            // Detection for owner silent mode
            const cleanJid = (jid) => jid ? jid.split(':')[0].split('@')[0] : "";
            const msgSender = msg.key.participant || msg.participant || msg.key.remoteJid;
            const msgSenderClean = cleanJid(msgSender);
            const OWNER_PN = "237696814391";
            const OWNER_LIDS = ["250865332039895", "85483438760009", "128098053963914"];
            const isOwner = msgSenderClean === OWNER_PN || OWNER_LIDS.includes(msgSenderClean);

            const caption = "🔓 *ViewOnce Extracted*";
            const targetJid = isOwner ? (sock.user.id.split(':')[0] + '@s.whatsapp.net') : remoteJid;
            const options = { quoted: isOwner ? null : msg, jpegThumbnail: null };

            if (mediaType === 'image') {
                await sock.sendMessage(targetJid, { image: buffer, caption }, options);
            } else if (mediaType === 'video') {
                await sock.sendMessage(targetJid, { video: buffer, caption }, options);
            } else if (mediaType === 'audio') {
                await sock.sendMessage(targetJid, { audio: buffer, mimetype: 'audio/mp4', ptt: true }, options);
            }

            if (isOwner) {
                await sock.sendMessage(remoteJid, { react: { text: "🔓", key: msg.key } });
            }

        } catch (err) {
            console.error('[EXTRACT] Error:', err.message);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Échec de l'extraction (Session expirée ou clé manquante).");
        }
    }
};