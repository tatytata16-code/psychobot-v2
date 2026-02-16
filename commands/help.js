// commands/help.js
const { proto, generateWAMessageFromContent, prepareWAMessageMedia } = require('@whiskeysockets/baileys');
const log = require('../logger')(module);

module.exports = {
    name: 'help',
    description: "Affiche le menu interactif (Liste).",
    run: async ({ sock, msg, commands, replyWithTag }) => {
        if (!sock.user) return;

        const BOT_NAME = "PSYCHO BOT V2";
        const sender = msg.pushName || "Utilisateur";
        const remoteJid = msg.key.remoteJid;

        log(`Commande HELP reçue de ${remoteJid} `);

        // 1. Define Categories & Commands
        const categories = {
            "🤖 AI & DATA": ["ai", "imagine", "resume", "aisay", "llama", "transcript", "translate"],
            "📥 DOWNLOADERS": ["play", "video", "statusdown"],
            "🛠️ UTILS": ["about", "ping", "sticker", "say", "extract", "audio", "av", "chipmunks", "pp"],
            "🎮 JEUX": ["coinflip", "guess", "motgame", "listgame"],
            "👥 GROUPE": ["tagall", "add", "kick", "promote", "demote", "group", "delete"],
            "👑 ADMIN": ["admin", "antilink", "antidelete", "logout", "session", "statusall", "statusdown"]
        };

        // 2. Build the Sections for the List
        const sections = [];
        for (const [catName, cmdList] of Object.entries(categories)) {
            const rows = cmdList.map(cmd => ({
                header: "",
                title: `!${cmd} `,
                description: commands.get(cmd)?.description || "Commande Bot",
                id: `!${cmd} ` // The ID acts as the command when selected
            }));

            sections.push({
                title: catName,
                highlight_label: "Popular",
                rows: rows
            });
        }

        // 3. Define the "Single Select" Button
        const buttons = [
            {
                name: "single_select",
                buttonParamsJson: JSON.stringify({
                    title: "✨ OUVRIR LE MENU",
                    sections: sections
                })
            }
        ];

        // 4. Message Body (Clean & Professional)
        let menuBody = `╭───≼ 🤖 * ${BOT_NAME}* ≽───╮\n`;
        menuBody += `│  Salut * ${sender}* 👋\n`;
        menuBody += `│  Cliquez ci - dessous pour voir les commandes.\n`;
        menuBody += `│  _Si le bouton ne s'affiche pas, tapez !ai_ \n`;
        menuBody += `╰───≼ 🔥 XYBERCLAN 🔥 ≽───╯`;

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
                            buttons: buttons,
                            messageParamsJson: ""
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
            // Robust Fallback: Send text list if interactive fails
            let fallbackText = `*${BOT_NAME} - Mode Texte*\n\n`;
            for (const [cat, list] of Object.entries(categories)) {
                fallbackText += `*${cat}*: ${list.join(', ')}\n`;
            }
            await replyWithTag(sock, remoteJid, msg, fallbackText);
        }
    }
};