// commands/help.js
const { proto, generateWAMessageFromContent, prepareWAMessageMedia } = require('@whiskeysockets/baileys');
const log = require('../logger')(module);

module.exports = {
    name: 'help',
    description: "Affiche le menu d'aide du bot avec des boutons interactifs.",
    run: async ({ sock, msg, commands, replyWithTag }) => {
        if (!sock.user) return;

        const BOT_NAME = "PSYCHO BOT V2";
        const sender = msg.pushName || "Utilisateur";
        const remoteJid = msg.key.remoteJid;
        const width = 12;

        log(`Commande HELP reçue de ${remoteJid}`);

        // Define categories first (so we can count commands if needed)
        const categories = {
            "🤖 AI & DATA": ["ai", "aisay", "llama", "transcript", "translate"],
            "🛠️ UTILS": ["about", "ping", "sticker", "say", "extract", "audio", "av", "chipmunks", "pp"],
            "🎮 JEUX": ["coinflip", "guess", "motgame", "listgame"],
            "👥 GROUPE": ["tagall", "add", "kick", "promote", "demote", "group", "delete"],
            "👑 ADMIN": ["admin", "antilink", "antidelete", "logout", "session", "statusall", "statusdown"]
        };

        // Construct the list text (Menu Contents)
        let menuBody = `╭───≼ 🤖 *${BOT_NAME}* ≽───╮\n`;
        menuBody += `│  Salut *${sender}* 👋\n`;
        menuBody += `│  Voici les commandes disponibles :\n`;

        let i = 1;
        for (const [catName, cmdList] of Object.entries(categories)) {
            menuBody += `│\n│  *${i}. ${catName}*\n`;
            // Only list if commands exist
            // Short summary style like screenshot? Or full list? 
            // Screenshot shows categories. Let's list commands under categories for clarity.
            const catCmds = cmdList.join(", ");
            menuBody += `│  └ ${catCmds}\n`;
            i++;
        }

        menuBody += `│\n╰───≼ 🔥 XYBERCLAN 🔥 ≽───╯\n`;
        menuBody += `\n_Utilisez !commande pour exécuter._`;

        // Define Buttons using Baileys Native Flow (Interactive Message)
        const buttons = [
            {
                name: "quick_reply",
                buttonParamsJson: JSON.stringify({
                    display_text: "📜 All Menu",
                    id: "!help" // Redirects back/Refreshes
                })
            },
            {
                name: "quick_reply",
                buttonParamsJson: JSON.stringify({
                    display_text: "⚡ System Speed",
                    id: "!ping"
                })
            },
            {
                name: "cta_url",
                buttonParamsJson: JSON.stringify({
                    display_text: "👤 Contact Owner",
                    url: "https://wa.me/237696814391",
                    merchant_url: "https://wa.me/237696814391"
                })
            }
        ];

        const msgParams = {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: {
                        body: { text: menuBody },
                        footer: { text: "© PSYCHOBOT V2 | 2026" },
                        header: {
                            title: "",
                            subtitle: "Main Menu",
                            hasMediaAttachment: false
                        },
                        nativeFlowMessage: {
                            buttons: buttons
                        }
                    }
                }
            }
        };

        try {
            const generatedMsg = generateWAMessageFromContent(remoteJid, msgParams, { userJid: sock.user.id });
            await sock.relayMessage(remoteJid, generatedMsg.message, { messageId: generatedMsg.key.id });
        } catch (e) {
            log(`[HELP] Erreur sending interactive message: ${e.message}`);
            // Fallback to simple text if relay fails (rare but good practice)
            await replyWithTag(sock, remoteJid, msg, menuBody);
        }
    }
};