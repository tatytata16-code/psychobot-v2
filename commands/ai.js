const axios = require('axios');

module.exports = {
    name: 'ai',
    description: 'Posez une question à l\'IA (GPT-4)',
    run: async ({ sock, msg, args, replyWithTag }) => {
        const question = args.join(" ");
        if (!question) return replyWithTag(sock, msg.key.remoteJid, msg, "❌ Posez une question. Ex: !ai Bonjour");

        try {
            await replyWithTag(sock, msg.key.remoteJid, msg, "🤔 Réflexion...");

            // Using a free API shim (Change this to your own OpenAI key if needed)
            // Service: Hercai (Free for educational use)
            const response = await axios.get(`https://hercai.zaidrake.com/v2/hercai?question=${encodeURIComponent(question)}`);

            const reply = response.data.reply;
            await replyWithTag(sock, msg.key.remoteJid, msg, reply);

        } catch (error) {
            console.error(error);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Erreur API IA. Réessayez plus tard.");
        }
    }
};
