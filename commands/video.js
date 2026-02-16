const ytSearch = require('yt-search');
const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'video',
    description: "Télécharge une vidéo YouTube (Bypass Render Restrictions).",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const query = args.join(" ");
        const from = msg.key.remoteJid;

        if (!query) return replyWithTag(sock, from, msg, "❌ Entrez le nom d'une vidéo.");

        try {
            await replyWithTag(sock, from, msg, `🔎 Recherche de "${query}"...`);

            // 1. Search for the video
            const searchResult = await ytSearch(query);
            const video = searchResult.videos.length > 0 ? searchResult.videos[0] : null;

            if (!video) return replyWithTag(sock, from, msg, "❌ Aucun résultat trouvé.");

            const { title, timestamp, url } = video;

            await sock.sendMessage(from, {
                text: `🎥 *Vidéo trouvée :* ${title}\n⏱️ *Durée :* ${timestamp}\n🔗 *Lien :* ${url}`
            }, { quoted: msg });

            await replyWithTag(sock, from, msg, "⏳ Téléchargement de la vidéo en cours (Bypass Mode)...");

            // 2. Use Cobalt API to bypass restrictions
            const cobaltApi = "https://api.cobalt.tools/api/json";

            const cobaltResponse = await axios.post(cobaltApi, {
                url: url,
                videoQuality: "720", // Standard high quality
                youtubeVideoCodec: "h264",
                youtubeProxy: true
            }, {
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                }
            });

            if (cobaltResponse.data.status === "error" || cobaltResponse.data.status === "picker") {
                throw new Error(cobaltResponse.data.text || "Erreur Cobalt");
            }

            const downloadUrl = cobaltResponse.data.url;
            if (!downloadUrl) throw new Error("Lien de téléchargement non généré.");

            // 3. Download the video file
            const videoBuffer = await axios.get(downloadUrl, { responseType: 'arraybuffer' });

            // 4. Send to WhatsApp
            await sock.sendMessage(from, {
                video: Buffer.from(videoBuffer.data),
                caption: `✅ *${title}*`,
                fileName: `${title}.mp4`
            }, { quoted: msg });

            log(`[Video] Successfully sent: ${title}`);

        } catch (err) {
            console.error('[Video Error]:', err.response?.data || err.message);

            const errorText = err.response?.data?.text || err.message;
            if (errorText.includes("rate limit")) {
                await replyWithTag(sock, from, msg, "❌ Limite de requêtes atteinte. Réessayez plus tard.");
            } else {
                await replyWithTag(sock, from, msg, `❌ Échec: ${errorText}. Essayez un autre titre.`);
            }
        }
    }
};
