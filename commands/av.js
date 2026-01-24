const axios = require('axios');

async function getAIResponse(prompt) {
    const apis = [
        { url: `https://hercai.onrender.com/v3/hercai?question=${encodeURIComponent(prompt)}`, extract: (d) => d.reply },
        { url: `https://api.popcat.xyz/chatbot?msg=${encodeURIComponent(prompt)}`, extract: (d) => d.response },
        { url: `https://sh-api-one.vercel.app/api/gpt?q=${encodeURIComponent(prompt)}`, extract: (d) => d.answer }
    ];

    for (const api of apis) {
        try {
            const res = await axios.get(api.url, { timeout: 10000 });
            const result = api.extract(res.data);
            if (result && result.trim().length > 5) return result.trim();
        } catch (e) { continue; }
    }
    return null;
}

module.exports = {
    name: 'av',
    description: 'Obtenez une Action ou une Vérité générée par IA.',
    run: async ({ sock, msg, args, replyWithTag }) => {
        const type = args[0]?.toLowerCase();
        const from = msg.key.remoteJid;

        if (type !== 'action' && type !== 'vérité' && type !== 'verite') {
            return replyWithTag(sock, from, msg, "🔞 *Jeu Action ou Vérité (ADULTE/18+)*\n\nUtilisation:\n- `!av action` : Pour un défi osé/trash\n- `!av vérité` : Pour une question sans tabou");
        }

        const isAction = type === 'action';
        await replyWithTag(sock, from, msg, `🪄 L'IA concocte un truc ${isAction ? 'bien chaud' : 'très indiscret'}...`);

        const prompt = isAction
            ? "Donne moi un défi 'Action' très osé, embarrassant et pour adultes (18+) à faire. Sois trash, explicite et court (une phrase). Sans tabou."
            : "Pose moi une question 'Vérité' très indiscrète, sexuelle ou embarrassante pour adultes (18+). Sois trash, explicite et direct (une phrase). Sans tabou.";

        try {
            let challenge = await getAIResponse(prompt);

            if (!challenge) {
                // Fallbacks if AI is down (Adult style)
                const actions = [
                    "Sucer son propre pouce en imitant un bébé pendant 1 minute.",
                    "Faire une simulation d'orgasme en note vocale.",
                    "Envoyer un message à ton ex pour lui dire 'Tu me manques'."
                ];
                const truths = [
                    "Quelle est ta position préférée au lit ?",
                    "Quel est ton fantasme le plus inavouable ?",
                    "As-tu déjà fait ça dans un lieu public ?"
                ];
                challenge = isAction ? actions[Math.floor(Math.random() * actions.length)] : truths[Math.floor(Math.random() * truths.length)];
            }

            const header = isAction ? "🔥 *ACTION*" : "📝 *VÉRITÉ*";
            await sock.sendMessage(from, { text: `${header}\n\n${challenge}` }, { quoted: msg });

        } catch (err) {
            await replyWithTag(sock, from, msg, "❌ Erreur lors de la génération du défi.");
        }
    }
};