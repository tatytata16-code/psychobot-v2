// commands/imagine.js
const { icon } = require('@fortawesome/fontawesome-svg-core');
const axios = require('axios');
const log = require('../logger')(module);

module.exports = {
    name: 'imagine',
    description: "Génère une image haute qualité via AI (Flux/SDXL).",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const prompt = args.join(" ");
        const remoteJid = msg.key.remoteJid;

        if (!prompt) {
            return replyWithTag(sock, remoteJid, msg, "❌ Veuillez décrire l'image.\nExemple: *!imagine un chat cyberpunk sur une moto*");
        }

        log(`Commande IMAGINE reçue: "${prompt}"`);

        // React to indicate processing
        await sock.sendMessage(remoteJid, { react: { text: "🎨", key: msg.key } });
        // Send a temporary "Painting..." message if it takes time? Usually fast enough.

        try {
            // Using Pollinations.ai (Free, High Quality - Defaults to FLUX or SDXL)
            // It creates stunning images without API keys.
            const encodedPrompt = encodeURIComponent(prompt);
            const seed = Math.floor(Math.random() * 100000);

            // We use the 'flux' model for high accuracy (photorealism)
            const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=1024&seed=${seed}&model=flux&nologo=true`;

            const response = await axios.get(url, { responseType: 'arraybuffer' });
            const buffer = Buffer.from(response.data, 'utf-8');

            await sock.sendMessage(remoteJid, {
                image: buffer,
                caption: `🎨 *Imagine:* ${prompt}\n🧠 *Model:* Flux Realism\n🤖 *Bot:* Psychobot V2`
            }, { quoted: msg });

            // Success reaction
            await sock.sendMessage(remoteJid, { react: { text: "🖼️", key: msg.key } });

        } catch (e) {
            console.error(e);
            log(`[IMAGINE] Error: ${e.message}`);
            await replyWithTag(sock, remoteJid, msg, "❌ Erreur lors de la génération. Le service est peut-être surchargé.");
            await sock.sendMessage(remoteJid, { react: { text: "❌", key: msg.key } });
        }
    }
};
