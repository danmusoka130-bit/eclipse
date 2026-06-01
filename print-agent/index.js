const axios = require('axios');
const path = require('path');
const fs = require('fs');
const ptp = require('pdf-to-printer');
const dotenv = require('dotenv');
const puppeteer = require('puppeteer-core');

const isPkg = typeof process.pkg !== 'undefined';
const baseDir = isPkg ? path.dirname(process.execPath) : __dirname;
const envPath = path.join(baseDir, '.env');

if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
} else {
    dotenv.config();
}

const API_URL = process.env.API_URL || 'http://localhost:3000/api/print-queue';
const PRINTER_NAME = process.env.PRINTER_NAME || ''; 
const POLL_INTERVAL = parseInt(process.env.POLL_INTERVAL) || 3000;

console.log('--- Configuration de l\'Agent ---');
console.log('API URL:', API_URL);
console.log('Imprimante:', PRINTER_NAME || 'Par défaut');
console.log('Intervalle:', POLL_INTERVAL, 'ms');
console.log('---------------------------------');

const possibleChromePaths = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')
];

let CHROME_PATH = possibleChromePaths.find(p => p && fs.existsSync(p));

console.log('--- Agent d\'Impression Eclipse (Core) ---');
console.log('Chrome:', CHROME_PATH || 'NON TROUVÉ');
if (!CHROME_PATH) console.error('ERREUR: Chrome est requis sur ce PC.');
console.log('-----------------------------------------');

async function processJob(job) {
    const tempPdfPath = path.join(baseDir, `temp_print_${job.id}.pdf`);
    let browser = null;
    
    try {
        console.log(`Traitement du job #${job.id}...`);
        await axios.patch(API_URL, { id: job.id, status: 'processing' });
        
        if (!CHROME_PATH || !fs.existsSync(CHROME_PATH)) {
            throw new Error(`Chrome introuvable au chemin: ${CHROME_PATH}`);
        }

        browser = await puppeteer.launch({
            executablePath: CHROME_PATH,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        console.log('Navigateur lancé.');

        const page = await browser.newPage();
        await page.setContent(job.content, { waitUntil: 'networkidle0' });
        
        await page.pdf({
            path: tempPdfPath,
            width: '80mm',
            printBackground: true,
            margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' }
        });

        await browser.close();
        browser = null;

        const printOptions = {};
        if (PRINTER_NAME) printOptions.printer = PRINTER_NAME;

        await ptp.print(tempPdfPath, printOptions);
        await axios.patch(API_URL, { id: job.id, status: 'completed' });
        console.log(`Job #${job.id} imprimé.`);

    } catch (error) {
        console.error(`Erreur job #${job.id}:`, error.message);
        if (browser) await browser.close();
        await axios.patch(API_URL, { id: job.id, status: 'failed', errorMessage: error.message });
    } finally {
        if (fs.existsSync(tempPdfPath)) fs.unlinkSync(tempPdfPath);
    }
}

async function pollQueue() {
    try {
        const response = await axios.get(API_URL + '?status=pending');
        const jobs = response.data;
        if (jobs && jobs.length > 0) {
            for (const job of jobs) await processJob(job);
        }
    } catch (error) {
        console.error('Erreur API:', error.message);
    }
}

setInterval(pollQueue, POLL_INTERVAL);
pollQueue();
