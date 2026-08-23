const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'spotify',
    aliases: ['sp', 'spdl'],
    description: "Télécharge une musique depuis Spotify.",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const query = args.join(" ");
        const from = msg.key.remoteJid;

        if (!query) return replyWithTag(sock, from, msg, "❌ Entrez le nom d'une musique ou un lien Spotify.");

        try {
            await replyWithTag(sock, from, msg, `🔎 Recherche sur Spotify : "${query}"...`);

            // 1. Try Vreden Spotify Downloader
            const apiUrl = `https://api.vreden.my.id/api/v1/download/spotify?query=${encodeURIComponent(query)}`;

            try {
                const response = await axios.get(apiUrl);
                if (response.data?.status && response.data?.result) {
                    const result = response.data.result;
                    const downloadUrl = typeof result.download === 'string' ? result.download : result.download?.url;

                    if (downloadUrl) {
                        const metadataText = `🎵 *Spotify Downloader*\n━━━━━━━━━━━━━━\n📌 *Titre:* ${result.title}\n👤 *Artiste:* ${result.artists || 'Inconnu'}\n💿 *Album:* ${result.album || 'N/A'}\n🗓️ *Date:* ${result.release_date || 'N/A'}\n━━━━━━━━━━━━━━\n🚀 _Extraction terminée_`;

                        // Send text info first
                        await sock.sendMessage(from, { text: metadataText }, { quoted: msg });

                        // Send audio
                        await sock.sendMessage(from, {
                            audio: { url: downloadUrl },
                            mimetype: 'audio/mp4',
                            ptt: true
                        }, { quoted: msg });

                        log(`[Spotify] Success: ${result.title}`);
                        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                        return;
                    }
                }
            } catch (vErr) {
                log(`[Spotify] Vreden failed: ${vErr.message}`);
            }

            throw new Error("Impossible de télécharger cette musique depuis Spotify.");

        } catch (err) {
            console.error('[Spotify Error]:', err.message);
            await replyWithTag(sock, from, msg, `❌ Échec Spotify: ${err.message}`);
        }
    }
};
