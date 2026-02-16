const path = require('path');
const fs = require('fs');

// Mock environment
process.env.RENDER = 'true';
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || ""; // Uses fallback if empty

const commandsDir = path.join(__dirname, 'commands');

// Mock Objects
const mockSock = {
    user: { id: 'bot@s.whatsapp.net' },
    sendMessage: async (jid, content, options) => {
        console.log(`[MOCK SEND] to ${jid}:`, Object.keys(content).join(', '));
        if (content.text) console.log(`   Text: ${content.text.substring(0, 100)}...`);
        if (content.image) console.log(`   Image: [Buffer]`);
        if (content.audio) console.log(`   Audio: [Buffer]`);
        if (content.video) console.log(`   Video: [Buffer]`);
        if (content.react) console.log(`   React: ${content.react.text}`);
        return { key: { id: 'mock-id' } };
    },
    relayMessage: async (jid, msg, opts) => {
        console.log(`[MOCK RELAY] to ${jid}`);
        return {};
    }
};

const mockMsg = {
    key: { remoteJid: 'user@s.whatsapp.net', id: 'msg-id' },
    pushName: 'Tester',
    message: { conversation: 'test' }
};

const replyWithTag = async (s, j, m, t) => {
    console.log(`[MOCK REPLY] ${t}`);
};

async function runTest() {
    console.log("🚀 Starting Command Verification Logic...");

    const testCases = [
        { name: 'ai', args: ['bonjour', 'comment', 'vas-tu?'] },
        { name: 'imagine', args: ['a', 'cute', 'robot', 'coding'] },
        { name: 'resume', args: ['simulate'], mockQuoted: "This is a very long text about something important that needs to be summarized. It has many details and repeating information about the nature of coding bots and how they help humanity in the year 2026." },
        { name: 'play', args: ['lofi', 'beats'] },
        { name: 'video', args: ['never', 'gonna', 'give', 'you', 'up'] },
        { name: 'help', args: [] }
    ];

    for (const test of testCases) {
        console.log(`\n--- Testing !${test.name} ---`);
        try {
            const command = require(path.join(commandsDir, `${test.name}.js`));

            const currentMsg = JSON.parse(JSON.stringify(mockMsg));
            if (test.mockQuoted) {
                currentMsg.message = {
                    extendedTextMessage: {
                        contextInfo: {
                            quotedMessage: { conversation: test.mockQuoted }
                        }
                    }
                };
            }

            // Mock commands map
            const mockCommands = new Map();
            mockCommands.set('ai', { description: 'AI Command' });
            mockCommands.set('imagine', { description: 'Imagine Command' });
            mockCommands.set('resume', { description: 'Resume Command' });
            mockCommands.set('play', { description: 'Play Command' });
            mockCommands.set('video', { description: 'Video Command' });

            await command.run({
                sock: mockSock,
                msg: currentMsg,
                args: test.args,
                replyWithTag,
                commands: mockCommands
            });
            console.log(`✅ !${test.name} run finished.`);
        } catch (e) {
            console.error(`❌ !${test.name} failed:`, e.message);
        }
    }

    console.log("\n✨ Verification Complete.");
    process.exit(0);
}

runTest();
