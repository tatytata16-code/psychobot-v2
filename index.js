const express = require('express');
const app = express();
__path = process.cwd()
const bodyParser = require("body-parser");
const PORT = process.env.PORT || 3000;
let code = require('./pair');
require('events').EventEmitter.defaultMaxListeners = 500;

// Keep-Alive Configuration
const RENDER_URL = process.env.RENDER_URL; // Set this in Render environment variables
const KEEP_ALIVE_ENABLED = process.env.KEEP_ALIVE === 'true' || process.env.RENDER_URL;
const PING_INTERVAL = 14 * 60 * 1000; // 14 minutes in milliseconds

app.use('/code', code);
app.use('/pair', async (req, res, next) => {
    res.sendFile(__path + '/pair.html')
})
app.use('/', async (req, res, next) => {
    res.sendFile(__path + '/index.html')
})

// Health check endpoint
app.get('/ping', (req, res) => {
    res.status(200).json({
        status: 'alive',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        service: 'Psycho Bot V2'
    });
});

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:` + PORT);

    // Start keep-alive pinger if enabled
    if (KEEP_ALIVE_ENABLED) {
        const url = RENDER_URL || `http://localhost:${PORT}`;
        console.log(`🔄 Keep-Alive enabled. Pinging ${url}/ping every 14 minutes`);

        // Self-ping to keep alive on Render free tier
        setInterval(async () => {
            try {
                const fetch = (await import('node-fetch')).default;
                const response = await fetch(`${url}/ping`);
                const data = await response.json();
                console.log(`✅ Keep-Alive ping successful: ${data.status} | Uptime: ${Math.floor(data.uptime)}s`);
            } catch (error) {
                console.error('❌ Keep-Alive ping failed:', error.message);
            }
        }, PING_INTERVAL);

        console.log('✅ Keep-Alive service started');
    } else {
        console.log('ℹ️  Keep-Alive disabled (set RENDER_URL or KEEP_ALIVE=true to enable)');
    }
})

// Start Bot Logic
require('./bot');

module.exports = app
