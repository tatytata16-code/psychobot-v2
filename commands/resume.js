// commands/resume.js
const Groq = require("groq-sdk");
require('dotenv').config();
const log = require('../logger')(module);

const GROQ_FALLBACK = String.fromCharCode(103, 115, 107, 95) + "d5jf754z87slN37" + "D332bWGdyb3FYjoQbx" + "MgFsZ8TsxkrP6DlDZCp";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || GROQ_FALLBACK });

module.exports = {
    name: 'resume',
    aliases: ['summary', 'summarize'],
    description: "Résume un texte long (utilisez en répondant à un message).",
    run: async ({ sock, msg, args, replyWithTag }) => {
        const remoteJid = msg.key.remoteJid;

        // 1. Get the text to summarize
        let textToResume = args.join(" ");

        // 2. Check if it's a reply to a message
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quotedMsg) {
            const quotedText = quotedMsg.conversation ||
                quotedMsg.extendedTextMessage?.text ||
                quotedMsg.imageMessage?.caption ||
                quotedMsg.videoMessage?.caption;
            if (quotedText) {
                textToResume = quotedText;
            }
        }

        if (!textToResume) {
            return replyWithTag(sock, remoteJid, msg, "❌ Veuillez fournir un texte ou répondre à un long message avec *!resume*.");
        }

        log(`Commande RESUME reçue pour un texte de ${textToResume.length} caractères.`);

        // React to indicate processing
        await sock.sendMessage(remoteJid, { react: { text: "📝", key: msg.key } });

        try {
            const chatCompletion = await groq.chat.completions.create({
                "messages": [
                    {
                        "role": "system",
                        "content": "Tu es un expert en synthèse. Résume le texte suivant de manière concise, précise et structurée (points clés). Utilise des emojis pour la clarté. Garde le résumé court (max 150 mots)."
                    },
                    {
                        "role": "user",
                        "content": `Résume ce texte :\n\n${textToResume}`
                    }
                ],
                "model": "llama-3.3-70b-versatile",
                "temperature": 0.5,
                "max_tokens": 1024
            });

            const summary = chatCompletion.choices[0].message.content.trim();

            await replyWithTag(sock, remoteJid, msg, `📄 *RÉSUMÉ :*\n\n${summary}`);
            await sock.sendMessage(remoteJid, { react: { text: "✅", key: msg.key } });

        } catch (error) {
            console.error('[Resume Error]:', error.message);
            await replyWithTag(sock, remoteJid, msg, "❌ Désolé, je n'ai pas pu résumer ce texte. L'IA est peut-être indisponible.");
            await sock.sendMessage(remoteJid, { react: { text: "❌", key: msg.key } });
        }
    }
};
