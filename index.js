import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { renderMarkdown } from './lib/markdown.js';
import { launchBrowser, loadDocument } from './lib/browser.js';

const defaultMargin = { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' };
const formats = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'letter', 'legal', 'tabloid', 'ledger'];
const themes = ['default', 'neutral', 'dark', 'forest', 'base'];

async function readText(path, label) {
    try {
        return await readFile(path, 'utf8');
    } catch (error) {
        throw new Error(`Could not read ${label} "${path}": ${error.message}`, { cause: error });
    }
}

/** Convert a Markdown file to PDF and resolve with { success: true, output }. */
export async function convert(input, output, options = {}) {
    const inputPath = resolve(input);
    const outputPath = resolve(output);
    const {
        format = 'A4', margin = {}, landscape = false, mermaidTheme = 'neutral',
        css, title = 'Markdown to PDF', allowHtml = false, noSandbox = false
    } = options;

    if (typeof format !== 'string' || !formats.includes(format.toLowerCase())) {
        throw new Error(`Invalid PDF format "${format}". Choose A0 to A6, Letter, Legal, Tabloid or Ledger.`);
    }
    if (!themes.includes(mermaidTheme)) {
        throw new Error(`Invalid Mermaid theme "${mermaidTheme}". Choose ${themes.join(', ')}.`);
    }
    const margins = { ...defaultMargin };
    for (const side of Object.keys(margins)) {
        const value = margin[side];
        if (value === undefined) continue;
        if (!(typeof value === 'number' && Number.isFinite(value) && value >= 0) &&
            !(typeof value === 'string' && /^(?:\d+(?:\.\d+)?|\.\d+)(?:px|mm|cm|in)?$/i.test(value))) {
            throw new Error(`Invalid ${side} margin "${value}". Use a non-negative length in px, mm, cm or in.`);
        }
        margins[side] = value;
    }

    const markdown = await readText(inputPath, 'Markdown file');
    const target = await stat(outputPath).catch(error => {
        if (error.code !== 'ENOENT') throw error;
    });
    if (target) {
        const source = await stat(inputPath);
        if (source.dev === target.dev && source.ino === target.ino) {
            throw new Error('Input and output must be different files.');
        }
    }

    const customCss = css === undefined ? '' : await readText(resolve(css), 'CSS file');
    const content = renderMarkdown(markdown, { allowHtml: allowHtml === true });
    const browser = await launchBrowser({ noSandbox: noSandbox === true });
    let pdf;
    try {
        const page = await browser.newPage();
        await loadDocument(page, content, { inputDirectory: dirname(inputPath), customCss, title, mermaidTheme });
        pdf = await page.pdf({ format, margin: margins, landscape, printBackground: true });
    } finally {
        await browser.close();
    }

    try {
        await writeFile(outputPath, pdf);
    } catch (error) {
        throw new Error(`Could not write PDF "${outputPath}": ${error.message}`, { cause: error });
    }
    return { success: true, output };
}

export { convert as convertMarkdownToPdf, convert as default };
