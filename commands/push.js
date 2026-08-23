const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const log = require('../logger')(module);

module.exports = {
    name: 'push',
    description: "Envoie directement du code vers un repo GitHub sans clonage (API-first).",
    adminOnly: true,
    run: async ({ sock, msg, args, replyWithTag }) => {
        // Usage: !push <repo> <remote_path> [code_or_local_path]
        let repo = args[0];
        const remotePath = args[1];
        let content = args.slice(2).join(" ");
        const from = msg.key.remoteJid;

        // Quoted message support for content
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quotedMsg && !content) {
            content = quotedMsg.conversation || quotedMsg.extendedTextMessage?.text || "";
        }

        const GITHUB_USER = "psycho237-prog"; // Auto-detected from auth

        if (!repo || !remotePath) {
            return replyWithTag(sock, from, msg, `❌ *Usage* : !push <repo> <remote_path> <code>\nExemple: *!push test scripts/hello.py print('hi')*`);
        }

        // Auto-complete repo name if username is missing
        if (!repo.includes('/')) {
            log(`[Push] Auto-prepending username to repo: ${repo}`);
            repo = `${GITHUB_USER}/${repo}`;
        }

        try {
            await replyWithTag(sock, from, msg, `📡 Préparation de l'upload vers \`${repo}\` (Direct API)...`);

            // 1. If content is a local file path, read it
            const localFile = path.resolve(process.cwd(), content);
            let finalCode = content;
            if (content && fs.existsSync(localFile) && fs.lstatSync(localFile).isFile()) {
                log(`[Push] Local file detected: ${content}`);
                finalCode = fs.readFileSync(localFile, 'utf-8');
            }

            if (!finalCode) {
                return replyWithTag(sock, from, msg, "❌ Veuillez fournir du code ou un chemin de fichier local valide.");
            }

            // 2. Base64 Encode
            const base64Content = Buffer.from(finalCode).toString('base64');

            // 3. Get SHA if file exists (needed for update)
            log(`[Push] checking /repos/${repo}/contents/${remotePath}`);
            exec(`gh api /repos/${repo}/contents/${remotePath} -q .sha`, (err, stdout, stderr) => {
                const sha = stdout ? stdout.trim() : null;
                const shaParam = sha && sha !== "null" && sha !== "" ? `-f sha="${sha}"` : "";

                // 4. Perform the API Push (PUT)
                log(`[Push] Uploading content to ${repo}...`);
                const commitMessage = `Update ${path.basename(remotePath)} via PsychoBot`;
                const apiCmd = `gh api -H "Accept: application/vnd.github+json" --method PUT /repos/${repo}/contents/${remotePath} -f message="${commitMessage}" -f content="${base64Content}" ${shaParam}`;

                exec(apiCmd, async (apiErr, apiStdout, apiStderr) => {
                    if (apiErr) {
                        log(`[Push] Error: ${apiStderr || apiErr.message}`);
                        return replyWithTag(sock, from, msg, `❌ *Échec de l'upload* :\n\`\`\`\n${apiStderr || apiErr.message}\n\`\`\``);
                    }

                    const result = JSON.parse(apiStdout);
                    const htmlUrl = result.content?.html_url || `https://github.com/${repo}`;

                    await replyWithTag(sock, from, msg, `✅ *Succès !* Le fichier a été téléversé directement sur GitHub.\n\n📂 *Dépôt:* ${repo}\n📄 *Fichier:* ${remotePath}\n🔗 *Lien:* ${htmlUrl}`);
                    await sock.sendMessage(from, { react: { text: "🚀", key: msg.key } });
                });
            });

        } catch (err) {
            console.error(`[Push Error]:`, err.message);
            await replyWithTag(sock, from, msg, `❌ Erreur système Push: ${err.message}`);
        }
    }
};
