require('dotenv').config();
const Groq = require("groq-sdk");

// Initialize the Groq client
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function getLlamaResponse(userPrompt) {
    if (!userPrompt || typeof userPrompt !== 'string') {
        return "Please provide a valid prompt.";
    }

    console.log(`\n[Test] Sending prompt to Groq (Llama 3.3): "${userPrompt}"`);

    try {
        const chatCompletion = await groq.chat.completions.create({
            "messages": [
                {
                    "role": "system",
                    "content": "You are a helpful assistant running on a Node.js server."
                },
                {
                    "role": "user",
                    "content": userPrompt
                }
            ],
            // Intelligent and versatile model
            "model": "llama-3.3-70b-versatile",
            "temperature": 0.7,
            "max_tokens": 1024,
            "top_p": 1,
            "stream": false
        });

        return chatCompletion.choices[0].message.content;
    } catch (error) {
        console.error("Groq API Error:", error.message);
        if (error.status === 429) {
            return "⏳ Rate limit reached. Too many requests.";
        }
        return `Sorry, I encountered an error: ${error.message}`;
    }
}

// Interactive CLI test
const readline = require('readline').createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log('🚀 Groq Hybrid Tester (Llama 3.3)');
console.log('------------------------------------');

function ask() {
    readline.question('\nPrompt: ', async (input) => {
        if (input.toLowerCase() === 'exit') {
            readline.close();
            return;
        }

        console.log('⏳ Thinking...');
        const start = Date.now();
        const reply = await getLlamaResponse(input);
        const duration = Date.now() - start;

        console.log(`\n✨ Response (${duration}ms):`);
        console.log(reply);
        console.log('\n' + '-'.repeat(40));
        ask();
    });
}

ask();
