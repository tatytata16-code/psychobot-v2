const axios = require('axios');

module.exports = {
    name: 'translate',
    description: 'Traduit un texte dans la langue spécifiée. Usage: !translate <lang> <texte> ou répondez à un message avec !translate <lang>.',
    adminOnly: false,
    run: async ({ sock, msg, args, replyWithTag }) => {
        try {
            const remoteJid = msg.key.remoteJid;
            let targetLang = args[0] || 'fr';
            let textToTranslate = args.slice(1).join(" ");

            // Check if replying to a message
            const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            if (quotedMsg) {
                const quotedText = quotedMsg.conversation ||
                    quotedMsg.extendedTextMessage?.text ||
                    quotedMsg.imageMessage?.caption ||
                    quotedMsg.videoMessage?.caption;

                if (quotedText) {
                    textToTranslate = quotedText;
                    // If the first arg is not a 2-letter lang code, assume target is FR
                    if (args[0] && args[0].length !== 2) {
                        targetLang = 'fr';
                    }
                }
            }

            if (!textToTranslate) {
                return replyWithTag(sock, remoteJid, msg, "❌ Veuillez fournir un texte ou répondre à un message. Ex: !translate en Bonjour");
            }

            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(textToTranslate)}`;
            const res = await axios.get(url);

            const translation = res.data[0].map(item => item[0]).join("");
            const detectedLang = res.data[2];

            const responseText = `🌐 *Traduction (${detectedLang} ➔ ${targetLang})*\n\n${translation}`;

            await sock.sendMessage(remoteJid, { text: responseText }, { quoted: msg });

        } catch (err) {
            console.error('Translate Error:', err);
            await replyWithTag(sock, msg.key.remoteJid, msg, "❌ Une erreur est survenue lors de la traduction.");
        }
    }
};
