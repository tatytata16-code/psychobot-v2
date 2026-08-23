const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'dl',
    description: "Télécharge des médias depuis TikTok, Instagram, ou Facebook.",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const url = args[0];
        const from = msg.key.remoteJid;

        if (!url || !url.startsWith('http')) {
            return replyWithTag(sock, from, msg, "❌ Veuillez fournir un lien valide (TikTok, IG, FB).");
        }

        try {
            await replyWithTag(sock, from, msg, "⏳ Analyse du lien en cours...");

            let apiUrl = "";
            let platform = "";

            if (url.includes('tiktok.com')) {
                apiUrl = `https://api.vreden.my.id/api/tiktok?url=${encodeURIComponent(url)}`;
                platform = "TikTok";
            } else if (url.includes('instagram.com')) {
                apiUrl = `https://api.vreden.my.id/api/igdownload?url=${encodeURIComponent(url)}`;
                platform = "Instagram";
            } else if (url.includes('facebook.com') || url.includes('fb.watch')) {
                apiUrl = `https://api.vreden.my.id/api/fbdl?url=${encodeURIComponent(url)}`;
                platform = "Facebook";
            } else {
                return replyWithTag(sock, from, msg, "❌ Plateforme non supportée. Utilisez un lien TikTok, Instagram ou Facebook.");
            }

            const response = await axios.get(apiUrl);

            if (response.data?.status) {
                const result = response.data.result;
                let mediaUrl = "";
                let caption = `✅ *Extraital de ${platform}*`;

                if (platform === "TikTok") {
                    mediaUrl = result.video || result.nowm || result.watermark;
                    caption += `\n👤 *Auteur:* ${result.author?.nickname || 'Inconnu'}\n📝 *Desc:* ${result.title || 'N/A'}`;
                } else if (platform === "Instagram") {
                    mediaUrl = Array.isArray(result) ? result[0].url : result.url;
                } else if (platform === "Facebook") {
                    mediaUrl = result.hd || result.sd;
                }

                if (mediaUrl) {
                    await sock.sendMessage(from, {
                        video: { url: mediaUrl },
                        caption: caption
                    }, { quoted: msg });
                    await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                } else {
                    throw new Error("Impossible de récupérer l'URL de téléchargement.");
                }
            } else {
                throw new Error(response.data?.message || "Erreur API");
            }

        } catch (err) {
            console.error(`[DL Error]:`, err.message);
            await replyWithTag(sock, from, msg, `❌ Échec: ${err.message}`);
        }
    }
};
