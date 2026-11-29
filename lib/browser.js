import { randomUUID } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { escapeHtml } from './markdown.js';

const mimeTypes = new Map(Object.entries({
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.bmp': 'image/bmp'
}));

export async function launchBrowser({ noSandbox = false } = {}) {
    const args = ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server', '--dns-prefetch-disable'];
    if (noSandbox) args.push('--no-sandbox', '--disable-setuid-sandbox');
    try {
        return await puppeteer.launch({ args, pipe: true });
    } catch (error) {
        throw new Error(`Could not launch Chrome: ${error.message}`, { cause: error });
    }
}

function isInside(directory, path) {
    const fromRoot = relative(directory, path);
    return fromRoot !== '' && fromRoot !== '..' && !fromRoot.startsWith(`..${sep}`) && !isAbsolute(fromRoot);
}

async function readImage(directory, encodedPath) {
    try {
        const candidate = resolve(directory, decodeURIComponent(encodedPath));
        const contentType = mimeTypes.get(extname(candidate).toLowerCase());
        if (!contentType || !isInside(directory, candidate)) return;
        const path = await realpath(candidate);
        if (!isInside(directory, path) || !(await stat(path)).isFile()) return;
        return { contentType, body: await readFile(path) };
    } catch {
        // Unreadable or malformed image references are treated as missing images.
    }
}

export async function loadDocument(page, { html, diagrams }, { inputDirectory, customCss, title, mermaidTheme }) {
    // A synthetic origin gives relative images a base without exposing a file: origin or opening a server.
    const origin = `https://${randomUUID()}.md2pdf.invalid`;
    const mount = '/document/';
    const documentUrl = `${origin}${mount}index.html`;
    const cssUrl = `${origin}${mount}print.css`;
    const nonce = randomUUID();
    const policy = [
        "default-src 'none'", "img-src 'self' data:", "style-src 'self' 'unsafe-inline'",
        `script-src 'nonce-${nonce}'`, "base-uri 'none'", "form-action 'none'", 'sandbox allow-scripts allow-same-origin'
    ].join('; ');
    const directory = await realpath(inputDirectory);
    const styles = await readFile(new URL('./print.css', import.meta.url), 'utf8');
    const documentHtml = `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="${cssUrl}">
</head>
<body>${html}</body>
</html>`;

    let documentServed = false;
    page.on('request', async request => {
        if (request.method() !== 'GET') return request.abort('blockedbyclient');
        if (!documentServed && request.isNavigationRequest() && request.frame() === page.mainFrame() &&
            request.url() === documentUrl) {
            documentServed = true;
            return request.respond({
                contentType: 'text/html; charset=utf-8',
                headers: { 'Content-Security-Policy': policy },
                body: documentHtml
            });
        }
        if (request.resourceType() === 'stylesheet' && request.url() === cssUrl) {
            return request.respond({ contentType: 'text/css; charset=utf-8', body: `${styles}\n${customCss}` });
        }
        const url = new URL(request.url());
        if (request.resourceType() === 'image' && url.origin === origin && url.pathname.startsWith(mount)) {
            const image = await readImage(directory, url.pathname.slice(mount.length));
            if (image) return request.respond(image);
        }
        return request.abort('blockedbyclient');
    });
    await page.setRequestInterception(true);
    await page.setOfflineMode(true);
    await page.emulateMediaType('print');
    await page.goto(documentUrl, { waitUntil: 'load' });

    if (diagrams.length) {
        // Only our local bundle may execute. The nonce is never part of the Markdown document.
        const bundle = fileURLToPath(import.meta.resolve('mermaid/dist/mermaid.min.js'));
        await page.evaluate((source, nonce) => {
            const script = document.createElement('script');
            script.nonce = nonce;
            script.textContent = source;
            document.head.append(script);
            script.remove();
        }, await readFile(bundle, 'utf8'), nonce);
        await page.evaluate(async (sources, theme) => {
            const { mermaid } = globalThis;
            if (typeof mermaid?.initialize !== 'function' || typeof mermaid.render !== 'function') {
                throw new Error('Could not load the local Mermaid browser bundle.');
            }
            // Mermaid 12 protects these settings from per-diagram overrides by default.
            mermaid.initialize({ theme, securityLevel: 'strict', startOnLoad: false, suppressErrorRendering: true });

            for (const [offset, source] of sources.entries()) {
                const number = offset + 1;
                try {
                    if (!source.trim()) throw new Error('The diagram is empty.');
                    if (source.length > 50_000) throw new Error('The diagram exceeds the 50,000-character limit.');
                    const node = document.getElementById(`md2pdf-diagram-${number}`);
                    if (!node) throw new Error('The diagram placeholder is missing.');
                    const { svg } = await mermaid.render(`md2pdf-svg-${number}`, source, node);
                    node.innerHTML = svg;
                } catch (error) {
                    throw new Error(`Mermaid diagram ${number}: ${error?.message ?? error}`);
                }
            }
        }, diagrams, mermaidTheme);
    }
    await page.waitForNetworkIdle({ idleTime: 100 });
}
