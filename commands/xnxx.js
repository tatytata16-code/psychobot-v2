const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'xnxx',
    description: "Secret private command (Owner Only).",
    adminOnly: true,
    run: async ({ sock, msg, args, replyWithTag }) => {
        let query = args.join(" ");
        const from = msg.key.remoteJid;

        if (!query) {
            return replyWithTag(sock, from, msg, "❌ Veuillez fournir un lien ou un mot-clé (Ex: !xnxx latina).");
        }

        try {
            let targetUrl = query;

            // 1. Smart Search: If it's not a link, search first
            if (!query.startsWith('http')) {
                await replyWithTag(sock, from, msg, `🔎 Recherche secrète pour : "${query}"...`);
                const searchApi = `https://api.vreden.my.id/api/v1/search/xnxx?query=${encodeURIComponent(query)}`;
                const searchRes = await axios.get(searchApi);

                if (searchRes.data?.status && searchRes.data?.result?.search_data?.length > 0) {
                    targetUrl = searchRes.data.result.search_data[0].link;
                    log(`[XNXX] Found link via search: ${targetUrl}`);
                } else {
                    throw new Error("Aucun résultat trouvé pour votre recherche.");
                }
            }

            // 2. Extraction Mode
            await replyWithTag(sock, from, msg, "⏳ Extraction en cours (Secret Mode)...");

            const apiUrl = `https://api.vreden.my.id/api/v1/download/xnxx?url=${encodeURIComponent(targetUrl)}`;
            const response = await axios.get(apiUrl);

            if (response.data?.status && response.data?.result) {
                const result = response.data.result;
                const downloadUrl = result.download?.high || result.download?.low;

                if (downloadUrl) {
                    const caption = `🔞 *Extraction Secrète*\n━━━━━━━━━━━━━━\n📌 *Titre:* ${result.title}\n⏱️ *Durée:* ${result.duration}s\n🔗 *Lien:* ${result.link}`;

                    await sock.sendMessage(from, {
                        video: { url: downloadUrl },
                        caption: caption
                    }, { quoted: msg });

                    log(`[XNXX] Success: ${result.title}`);
                    await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
                } else {
                    throw new Error("Impossible de trouver le lien de téléchargement.");
                }
            } else {
                throw new Error("L'API a retourné une erreur ou un lien invalide.");
            }

        } catch (err) {
            console.error(`[XNXX Error]:`, err.message);
            await replyWithTag(sock, from, msg, `❌ Échec: ${err.message}`);
        }
    }
};
