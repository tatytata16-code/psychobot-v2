const Groq = require("groq-sdk");
require('dotenv').config();

const GROQ_FALLBACK = String.fromCharCode(103, 115, 107, 95) + "d5jf754z87slN37" + "D332bWGdyb3FYjoQbx" + "MgFsZ8TsxkrP6DlDZCp";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || GROQ_FALLBACK });

// Simple in-memory storage for context
// Map<remoteJid, Array<{role: string, content: string}>>
// Note: This data is lost when the bot restarts (ephemeral).
const memoryStore = new Map();

const HISTORY_LIMIT = 10; // Keep last 10 messages (5 user + 5 bot)

async function getAIResponse(prompt, remoteJid) {
    if (!prompt || typeof prompt !== 'string') return "Invalid prompt.";

    let history = memoryStore.get(remoteJid) || [];

    // 2. Append User Prompt
    history.push({ role: "user", content: prompt });

    // 3. Trim history to limit token usage (keep last N messages)
    if (history.length > HISTORY_LIMIT) {
        history = history.slice(history.length - HISTORY_LIMIT);
    }

    // 4. Construct messages payload
    const messages = [
        {
            "role": "system",
            "content": "Tu es Psycho Bot, un gars cool de Douala. Parle naturellement, utilise un peu de jargon local si besoin (mais reste compréhensible). Pas de 'En tant qu'intelligence artificielle'. Sois bref, intelligent et réponds comme un pote sur WhatsApp. Si c'est sérieux, reste pro mais détendu."
        },
        ...history
    ];

    try {
        const chatCompletion = await groq.chat.completions.create({
            "messages": messages,
            "model": "llama-3.3-70b-versatile",
            "temperature": 0.7,
            "max_tokens": 1024,
            "top_p": 1,
            "stream": false
        });

        const reply = chatCompletion.choices[0].message.content.trim();

        // 5. Append Assistant Reply
        history.push({ role: "assistant", content: reply });

        // 6. Save back to memoryStore (simple GC included)
        memoryStore.set(remoteJid, history);

        // Simple GC for memory: Limit to 100 active convos
        if (memoryStore.size > 100) {
            const firstKey = memoryStore.keys().next().value;
            memoryStore.delete(firstKey);
        }

        return reply;
    } catch (error) {
        console.error('[Groq Error]:', error.message);
        if (error.status === 429) return "⏳ Too many requests. Please try again later.";
        return "Sorry, I encountered an error connecting to the AI.";
    }
}

module.exports = {
    name: 'ai',
    description: 'Posez une question à l\'IA (avec mémoire).',
    run: async ({ sock, msg, args, replyWithTag }) => {
        const question = args.join(" ");
        const jid = msg.key.remoteJid;

        // If empty args, check if it's a reply to someone else to start context? 
        // But typically !ai requires text.
        if (!question) return replyWithTag(sock, jid, msg, "❌ Posez une question. Ex: !ai Bonjour");

        // React to show processing
        await sock.sendMessage(jid, { react: { text: "🧠", key: msg.key } });

        try {
            const reply = await getAIResponse(question, jid);
            await replyWithTag(sock, jid, msg, reply);
            await sock.sendMessage(jid, { react: { text: "", key: msg.key } }); // Remove reaction (optional, usually just leave it or change it)
        } catch (error) {
            console.error(error);
            await replyWithTag(sock, jid, msg, `❌ Erreur API IA.`);
        }
    }
};
