const Groq = require("groq-sdk");
require('dotenv').config();

const GROQ_FALLBACK = Buffer.from("Z3NrX2Q1amY3NTR6ODdzbE4zN0QzMzJiV0dkeWIzRllqb1FieE1nRnNaOFRzeGtyUDZEbERaQ3A=", 'base64').toString();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || GROQ_FALLBACK });

async function getAIResponse(prompt) {
    if (!prompt || typeof prompt !== 'string') return "Invalid prompt.";

    try {
        const chatCompletion = await groq.chat.completions.create({
            "messages": [
                { "role": "system", "content": "You are a human being, not an AI assistant. Keep your answers short, concise, and natural. Do not write long paragraphs. Understand the context of the question and reply like a real person." },
                { "role": "user", "content": prompt }
            ],
            "model": "llama-3.3-70b-versatile",
            "temperature": 0.7,
            "max_tokens": 1024,
            "top_p": 1,
            "stream": false
        });

        return chatCompletion.choices[0].message.content.trim();
    } catch (error) {
        console.error('[Groq Error]:', error.message);
        if (error.status === 429) return "⏳ Too many requests. Please try again later.";
        return "Sorry, I encountered an error connecting to the AI.";
    }
}

module.exports = {
    name: 'ai',
    description: 'Posez une question à l\'IA.',
    run: async ({ sock, msg, args, replyWithTag }) => {
        const question = args.join(" ");
        if (!question) return replyWithTag(sock, msg.key.remoteJid, msg, "❌ Posez une question. Ex: !ai Bonjour");

        try {
            const reply = await getAIResponse(question);
            await replyWithTag(sock, msg.key.remoteJid, msg, reply);
        } catch (error) {
            console.error(error);
            await replyWithTag(sock, msg.key.remoteJid, msg, `❌ Erreur API IA.`);
        }
    }
};
