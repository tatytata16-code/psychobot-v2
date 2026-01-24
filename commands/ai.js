const axios = require('axios');

async function getAIResponse(prompt) {
    try {
        // Primary: Hercai v3
        const res = await axios.get(`https://hercai.onrender.com/v3/hercai?question=${encodeURIComponent(prompt)}`);
        return res.data.reply;
    } catch (e) {
        try {
            // Fallback: Alternative GPT API
            const res = await axios.get(`https://api.vreden.my.id/api/gpt4?text=${encodeURIComponent(prompt)}`);
            return res.data.result || res.data.reply;
        } catch (e2) {
            throw new Error("Toutes les IA sont saturées.");
        }
    }
}

module.exports = {
    name: 'ai',
    description: 'Posez une question à l\'IA (GPT-4)',
    run: async ({ sock, msg, args, replyWithTag }) => {
        const question = args.join(" ");
        if (!question) return replyWithTag(sock, msg.key.remoteJid, msg, "❌ Posez une question. Ex: !ai Bonjour");

        try {
            await replyWithTag(sock, msg.key.remoteJid, msg, "🤔 Réflexion...");
            const reply = await getAIResponse(question);
            await replyWithTag(sock, msg.key.remoteJid, msg, reply);
        } catch (error) {
            console.error(error);
            await replyWithTag(sock, msg.key.remoteJid, msg, `❌ ${error.message || "Erreur API IA."}`);
        }
    }
};
