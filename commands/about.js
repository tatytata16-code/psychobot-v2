module.exports = {
    name: "about",
    run: async ({ sock, msg }) => {
        const from = msg.key.remoteJid;

        const text = `
🤖 *Psycho-Bot*
Version : 1.1.0
Auteur : PSYCHO
Description : Bot WhatsApp multifonctions basé sur Baileys
⚡ Fonctions : Audio, Sticker, Mini-jeux, Admin, Utilitaires et plus

📱 Suivez l'auteur :
- Portfolio : https://psycho.is-a.dev
- GitHub : https://github.com/psycho237-prog
- TikTok : https://www.tiktok.com/@psych0941?_r=1&_t=ZS-943fcQyUiO5
- LinkedIn : https://www.linkedin.com/in/onana-gregoire-legrand-a18529282
        `;

        await sock.sendMessage(from, { text });
    }
};