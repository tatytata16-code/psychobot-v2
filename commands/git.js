const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const log = require('../logger')(module);

let sessionWorkingDir = process.cwd();

module.exports = {
    name: 'git',
    description: "Gère vos dépôts GitHub (Multi-Repo Support, Owner Only).",
    adminOnly: true,
    run: async ({ sock, msg, args, replyWithTag }) => {
        let subCommand = args[0] ? args[0].toLowerCase() : null;
        const from = msg.key.remoteJid;

        if (!subCommand) {
            return replyWithTag(sock, from, msg, "❌ *Usage Git Pro* :\n\n1️⃣ *Dossier actuel:* " + sessionWorkingDir + "\n\n📂 *Navigation*:\n!git cd <folder>\n!git init <name>\n!git clone <url>\n\n⚙️ *Opérations*:\n!git status\n!git add\n!git commit \"msg\"\n!git push\n!git pull\n\n🌐 *GitHub Cloud*:\n!git gh repo create <name>");
        }

        let fullCommand = "";

        if (subCommand === 'cd') {
            const targetDir = args[1];
            if (!targetDir) {
                sessionWorkingDir = process.cwd();
                return replyWithTag(sock, from, msg, "🏠 Retour au répertoire racine du Bot.");
            }
            const absPath = path.resolve(sessionWorkingDir, targetDir);
            if (!fs.existsSync(absPath)) return replyWithTag(sock, from, msg, `❌ Dossier introuvable: ${targetDir}`);

            sessionWorkingDir = absPath;
            return replyWithTag(sock, from, msg, `📂 Répertoire de travail défini:\n\`${sessionWorkingDir}\``);
        }

        const message = args.slice(1).join(" ");

        switch (subCommand) {
            case 'status': fullCommand = "git status"; break;
            case 'add': fullCommand = "git add ."; break;
            case 'commit':
                if (!message) return replyWithTag(sock, from, msg, "❌ Message de commit requis.");
                fullCommand = `git commit -m "${message.replace(/"/g, '\\"')}"`;
                break;
            case 'push': fullCommand = "git push"; break;
            case 'pull': fullCommand = "git pull"; break;
            case 'clone':
                if (!args[1]) return replyWithTag(sock, from, msg, "❌ URL manquante.");
                fullCommand = `git clone ${args[1]}`;
                break;
            case 'init':
                const repoName = args[1] || "new-repo";
                fullCommand = `git init ${repoName}`;
                break;
            case 'remote':
                if (args[1] === 'add' && args[2]) {
                    fullCommand = `git remote add origin ${args[2]}`;
                } else {
                    fullCommand = "git remote -v";
                }
                break;
            case 'gh':
                // Pass through to GitHub CLI
                if (args[1] === 'repo' && args[2] === 'create') {
                    const name = args[3] || "new-repo";
                    const visibility = args.includes('--public') ? '--public' : '--private';
                    fullCommand = `gh repo create ${name} ${visibility} --source=. --remote=origin`;
                } else {
                    fullCommand = `gh ${args.slice(1).join(" ")}`;
                }
                break;
            default:
                fullCommand = args.join(" "); // Raw git command fallback
        }

        try {
            await replyWithTag(sock, from, msg, `⚙️ \`git\` -> \`${fullCommand}\`...`);

            exec(fullCommand, { cwd: sessionWorkingDir, timeout: 60000 }, async (error, stdout, stderr) => {
                let report = "";
                if (stdout) report += `✅ *Stdout* :\n\`\`\`\n${stdout}\n\`\`\`\n`;
                if (stderr) report += `⚠️ *Stderr* :\n\`\`\`\n${stderr}\n\`\`\`\n`;
                if (error && !stderr) report += `❌ *Error* :\n\`\`\`\n${error.message}\n\`\`\``;

                if (!report) report = "✅ Commande exécutée avec succès (Aucun retour).";

                await replyWithTag(sock, from, msg, report);
                await sock.sendMessage(from, { react: { text: "🚀", key: msg.key } });
            });
        } catch (err) {
            await replyWithTag(sock, from, msg, `❌ Erreur système: ${err.message}`);
        }
    }
};
