const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const log = require('../logger')(module);
const Groq = require("groq-sdk");
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

module.exports = {
    name: 'py',
    description: "Exécute un script Python (Owner Only).",
    adminOnly: true,
    run: async ({ sock, msg, args, replyWithTag }) => {
        let code = args.join(" ");
        const from = msg.key.remoteJid;

        // 1. Quoted Message Support (Preserves formatting best)
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quotedMsg) {
            code = quotedMsg.conversation || quotedMsg.extendedTextMessage?.text || code;
        }

        if (!code) {
            return replyWithTag(sock, from, msg, "❌ Veuillez fournir le code Python ou répondre à un message contenant du code.");
        }

        const tempFile = path.join(__dirname, `temp_${Date.now()}.py`);

        try {
            // AI Fixing Layer: Fix indentation and syntax before running
            log(`[Py AI] Fixing code via Groq...`);
            const chatCompletion = await groq.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: "You are an expert Python developer. I will give you Python code that might be sent as a single line or with broken indentation from a chat app. Reconstruct it with correct Python indentation (4 spaces). If the code looks like a single line but contains logical blocks (if, for, def, etc.), restore the newlines and indents. Return ONLY the code, no markdown backticks, no explanations."
                    },
                    { role: "user", content: `Code to fix and format:\n\n${code}` }
                ],
                model: "llama-3.3-70b-versatile",
            });

            let fixedCode = chatCompletion.choices[0].message.content.trim();

            // Strip markdown code blocks if the AI included them
            if (fixedCode.startsWith('```')) {
                fixedCode = fixedCode.replace(/^```python\n|```python|^```\n|```$/g, '').trim();
            }
            log(`[Py AI] Code fixed. Executing cleaned code...`);

            // Write the fixed code to a temporary file
            fs.writeFileSync(tempFile, fixedCode);

            // Execute the python script
            // Setting a timeout of 10 seconds to avoid infinite loops
            exec(`python3 ${tempFile}`, { timeout: 10000 }, async (error, stdout, stderr) => {
                // Clean up the temp file
                if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

                if (error && error.killed) {
                    return replyWithTag(sock, from, msg, "❌ Erreur: Le script a pris trop de temps (Timeout).");
                }

                if (stderr) {
                    return replyWithTag(sock, from, msg, `❌ *Erreur Python* :\n\`\`\`\n${stderr}\n\`\`\`\n\n💡 *Code Source (Fixé par IA)*:\n\`\`\`python\n${fixedCode}\n\`\`\``);
                }

                if (stdout) {
                    const lines = stdout.trim().split('\n');

                    // If output is short and has multiple lines, maybe we send them separately?
                    // But usually one block is better for large outputs.
                    // The user specifically mentioned "sends the message five times".
                    // Let's send each line individually if there are few lines, or as a block if many.

                    if (lines.length <= 10) {
                        for (const line of lines) {
                            if (line.trim()) {
                                await sock.sendMessage(from, { text: line.trim() });
                            }
                        }
                    } else {
                        await replyWithTag(sock, from, msg, `✅ *Résultat* :\n\`\`\`\n${stdout}\n\`\`\``);
                    }
                } else {
                    await replyWithTag(sock, from, msg, "✅ Script exécuté sans retour (stdout vide).");
                }
            });

        } catch (err) {
            if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
            console.error(`[Python Exec Error]:`, err.message);
            await replyWithTag(sock, from, msg, `❌ Erreur système: ${err.message}`);
        }
    }
};
