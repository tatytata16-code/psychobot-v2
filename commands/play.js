const ytSearch = require('yt-search');
const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'play',
    description: "Télécharge une musique YouTube (Bypass Render Restrictions).",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const query = args.join(" ");
        const from = msg.key.remoteJid;

        if (!query) return replyWithTag(sock, from, msg, "❌ Entrez le nom d'une musique.");

        try {
            await replyWithTag(sock, from, msg, `🔎 Recherche de "${query}"...`);

            // 1. Search for the video
            const searchResult = await ytSearch(query);
            const video = searchResult.videos.length > 0 ? searchResult.videos[0] : null;

            if (!video) return replyWithTag(sock, from, msg, "❌ Aucun résultat trouvé.");

            const { title, timestamp, url } = video;

            await sock.sendMessage(from, {
                text: `🎵 *Musique trouvée :* ${title}\n⏱️ *Durée :* ${timestamp}\n🔗 *Lien :* ${url}`
            }, { quoted: msg });

            await replyWithTag(sock, from, msg, "⏳ Préparation du téléchargement (Bypass Mode)...");

            // 2. Use Cobalt API to bypass restrictions
            // Cobalt is extremely robust against YouTube's anti-bot measures.
            const cobaltApi = "https://api.cobalt.tools/api/json";

            const cobaltResponse = await axios.post(cobaltApi, {
                url: url,
                downloadMode: "audio", // Get audio only
                audioFormat: "mp3",
                audioBitrate: "128",
                youtubeVideoCodec: "h264",
                youtubeProxy: true // Crucial for cloud IPs
            }, {
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                }
            });

            if (cobaltResponse.data.status === "error") {
                throw new Error(cobaltResponse.data.text || "Erreur Cobalt");
            }

            const downloadUrl = cobaltResponse.data.url;
            if (!downloadUrl) throw new Error("Lien de téléchargement non généré.");

            // 3. Download the audio file from Cobalt's result
            const audioBuffer = await axios.get(downloadUrl, { responseType: 'arraybuffer' });

            // 4. Send to WhatsApp
            await sock.sendMessage(from, {
                audio: Buffer.from(audioBuffer.data),
                mimetype: 'audio/mpeg',
                fileName: `${title}.mp3`,
                ptt: false
            }, { quoted: msg });

            log(`[Play] Successfully sent: ${title}`);

        } catch (err) {
            console.error('[Play Error]:', err.response?.data || err.message);

            const errorText = err.response?.data?.text || err.message;
            if (errorText.includes("rate limit")) {
                await replyWithTag(sock, from, msg, "❌ Limite de requêtes atteinte. Réessayez dans une minute.");
            } else {
                await replyWithTag(sock, from, msg, `❌ Échec: ${errorText}. Essayez un autre titre.`);
            }
        }
    }
};