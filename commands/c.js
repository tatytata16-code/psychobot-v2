const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const log = require('../logger')(module);

module.exports = {
    name: 'c',
    description: "Exécute un script C (Compilé via GCC, Owner Only).",
    adminOnly: true,
    run: async ({ sock, msg, args, replyWithTag }) => {
        let code = args.join(" ");
        const from = msg.key.remoteJid;

        // Quoted message support
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quotedMsg) {
            code = quotedMsg.conversation || quotedMsg.extendedTextMessage?.text || code;
        }

        if (!code) {
            return replyWithTag(sock, from, msg, "❌ Veuillez fournir le code C ou répondre à un message avec du code.");
        }

        // Boilerplate check: if no main function, wrap it or warn?
        // Let's assume the user provides a full valid C program for !c.

        const timestamp = Date.now();
        const tempFile = path.join(__dirname, `temp_${timestamp}.c`);
        const outputFile = path.join(__dirname, `temp_${timestamp}.out`);

        try {
            fs.writeFileSync(tempFile, code);

            // Compile and Run
            log(`[C Exec] Compiling ${tempFile}...`);
            exec(`gcc ${tempFile} -o ${outputFile} && ${outputFile}`, { timeout: 15000 }, async (error, stdout, stderr) => {
                // Cleanup files
                if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
                if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);

                if (error && error.killed) {
                    return replyWithTag(sock, from, msg, "❌ Erreur: Le programme C a mis trop de temps (Timeout/Infinite Loop).");
                }

                if (stderr) {
                    return replyWithTag(sock, from, msg, `⚠️ *Stderr / Warning* :\n\`\`\`\n${stderr}\n\`\`\``);
                }

                if (stdout) {
                    const lines = stdout.trim().split('\n');
                    if (lines.length <= 10) {
                        for (const line of lines) {
                            if (line.trim()) await sock.sendMessage(from, { text: line.trim() });
                        }
                    } else {
                        await replyWithTag(sock, from, msg, `✅ *Résultat C* :\n\`\`\`\n${stdout}\n\`\`\``);
                    }
                } else if (!error) {
                    await replyWithTag(sock, from, msg, "✅ Programme C exécuté avec succès (Aucun retour stdout).");
                } else {
                    await replyWithTag(sock, from, msg, `❌ *Erreur de Compilation* :\n\`\`\`\n${error.message}\n\`\`\``);
                }
            });

        } catch (err) {
            if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
            if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);
            console.error(`[C Exec Error]:`, err.message);
            await replyWithTag(sock, from, msg, `❌ Erreur système C: ${err.message}`);
        }
    }
};
