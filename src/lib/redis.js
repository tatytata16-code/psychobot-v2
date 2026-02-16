const Redis = require("ioredis");

// Default to internal Redis URL or let user provide one
const REDIS_URL = process.env.REDIS_URL;

let redis = null;

if (REDIS_URL) {
    redis = new Redis(REDIS_URL, {
        retryStrategy(times) {
            const delay = Math.min(times * 50, 2000);
            return delay;
        },
        maxRetriesPerRequest: 3,
        // If connecting to Upstash or secure Redis, tls might be needed
        // but typically REDIS_URL handles it (rediss://)
    });

    redis.on("error", (err) => {
        // Suppress errors if Redis is down/optional so bot doesn't crash hard
        // But log once
        if (err.message.includes('ECONNREFUSED')) {
            // silent fail
        } else {
            console.error("[Redis] Error:", err.message);
        }
    });

    redis.on("connect", () => {
        console.log("[Redis] Connected successfully.");
    });
} else {
    console.log("[Redis] No REDIS_URL provided. Memory will be ephemeral (RAM only).");
}

module.exports = redis;
