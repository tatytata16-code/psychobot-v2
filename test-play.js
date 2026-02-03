const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const os = require('os');
const axios = require('axios');
const ffmpegPath = require('ffmpeg-static');

// Test Configuration
const VIDEO_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"; // Never Gonna Give You Up (Classic test)
const TEMP_DIR = os.tmpdir();
const BIN_DIR = path.join(__dirname, 'temp_bin'); // Local bin for test
const YT_DLP_PATH = path.join(BIN_DIR, 'yt-dlp');

if (!fs.existsSync(BIN_DIR)) fs.mkdirSync(BIN_DIR, { recursive: true });

async function ensureYtDlp() {
    console.log("Checking yt-dlp...");
    if (fs.existsSync(YT_DLP_PATH)) return YT_DLP_PATH;

    console.log("Downloading yt-dlp...");
    const url = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";
    const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream'
    });

    const writer = fs.createWriteStream(YT_DLP_PATH);
    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
        writer.on('finish', async () => {
            console.log("Download complete.");
            await execAsync(`chmod +x "${YT_DLP_PATH}"`);
            resolve(YT_DLP_PATH);
        });
        writer.on('error', reject);
    });
}

async function testDownload() {
    try {
        const ytPath = await ensureYtDlp();
        console.log(`Using yt-dlp at: ${ytPath}`);

        const outputTemplate = path.join(TEMP_DIR, `test_audio_${Date.now()}.%(ext)s`);

        // Check for cookies.txt (same as play.js)
        const cookiesPath = path.join(__dirname, 'cookies.txt');
        let cookieArg = "";
        if (fs.existsSync(cookiesPath)) {
            console.log("✅ Found cookies.txt - Using authenticated session");
            cookieArg = `--cookies "${cookiesPath}"`;
        } else {
            console.log("⚠️  No cookies.txt found - Using unauthenticated session");
        }

        // Exact command from play.js
        const cmd = `"${ytPath}" -f "bestaudio/best" -x --audio-format m4a --ffmpeg-location "${ffmpegPath}" --extractor-args "youtube:player_client=android" ${cookieArg} -o "${outputTemplate}" "${VIDEO_URL}" --no-playlist --no-warnings --no-check-certificate --add-header "referer:youtube.com"`;

        console.log(`\nExecuting Command:\n${cmd}\n`);
        console.log("Downloading...");

        const { stdout, stderr } = await execAsync(cmd);

        console.log("STDOUT:", stdout);
        if (stderr) console.error("STDERR:", stderr);

        console.log("\n✅ SUCCESS: Download finished without error.");
    } catch (error) {
        console.error("\n❌ FAILURE: Download failed.");
        console.error("Error Message:", error.message);
        if (error.stderr) console.error("STDERR Details:", error.stderr);
    }
}

testDownload();
