import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import convert, { convert as namedConvert, convertMarkdownToPdf } from 'mermaid-md-to-pdf-converter';
import { launchBrowser, loadDocument } from '../lib/browser.js';
import { renderMarkdown } from '../lib/markdown.js';

const fixture = name => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const readFixture = name => readFile(fixture(name), 'utf8');
const noSandbox = process.env.MD2PDF_TEST_NO_SANDBOX === '1';
const cli = fileURLToPath(new URL('../cli.js', import.meta.url));

function runCli(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 45_000 });
    assert.ifError(result.error);
    return result;
}

async function tempDirectory(t) {
    const directory = await mkdtemp(join(tmpdir(), 'md2pdf-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    return directory;
}

async function browserPage(t) {
    const browser = await launchBrowser({ noSandbox });
    t.after(() => browser.close());
    return browser.newPage();
}

test('code is escaped and raw HTML is text unless explicitly enabled', async t => {
    const markdown = await readFixture('markup.md');
    const page = await browserPage(t);
    const options = { inputDirectory: dirname(fixture('markup.md')), customCss: '', title: 'Markup' };

    await loadDocument(page, renderMarkdown(markdown), options);
    const escaped = await page.evaluate(() => ({
        code: document.querySelector('pre code').textContent,
        rawTags: document.querySelectorAll('#raw-inline, #raw-block, script').length,
        body: document.body.textContent
    }));
    assert.equal(escaped.code, '<div>Fish &amp; chips</div>\n<script>globalThis.codeBlockRan = true;</script>\n');
    assert.equal(escaped.rawTags, 0);
    assert.match(escaped.body, /<div id="raw-block">Raw block<\/div>/);

    const rawPage = await browserPage(t);
    await loadDocument(rawPage, renderMarkdown(markdown, { allowHtml: true }), options);
    const optedIn = await rawPage.evaluate(() => ({
        inline: document.querySelector('#raw-inline').textContent,
        block: document.querySelector('#raw-block').textContent,
        scriptPresent: Boolean(document.querySelector('script')),
        scriptRan: Boolean(globalThis.rawHtmlRan || globalThis.codeBlockRan)
    }));
    assert.deepEqual(optedIn, { inline: 'HTML', block: 'Raw block', scriptPresent: true, scriptRan: false });
});

test('Mermaid diagrams become SVG and the local image and custom CSS load', async t => {
    const page = await browserPage(t);
    const title = 'Release <draft> & notes';
    await loadDocument(page, renderMarkdown(await readFixture('document.md')), {
        inputDirectory: dirname(fixture('document.md')),
        customCss: await readFixture('print.css'),
        title,
        mermaidTheme: 'forest'
    });
    const result = await page.evaluate(() => ({
        diagrams: Array.from(document.querySelectorAll('.mermaid > svg'), node => ({
            text: node.textContent, width: node.getBoundingClientRect().width
        })),
        imageWidth: document.querySelector('img').naturalWidth,
        headingColor: getComputedStyle(document.querySelector('h1')).color,
        title: document.title
    }));
    assert.equal(result.diagrams.length, 2);
    assert.match(result.diagrams[0].text, /Publish/);
    assert.match(result.diagrams[1].text, /Approve/);
    assert.ok(result.diagrams.every(diagram => diagram.width > 0));
    assert.equal(result.imageWidth, 24);
    assert.equal(result.headingColor, 'rgb(12, 34, 56)');
    assert.equal(result.title, title);
});

test('Mermaid diagram front matter cannot override the strict security level', async t => {
    const page = await browserPage(t);
    await loadDocument(page, renderMarkdown(await readFixture('mermaid-config.md')), {
        inputDirectory: dirname(fixture('mermaid-config.md')),
        customCss: '',
        title: 'Diagram configuration',
        mermaidTheme: 'neutral'
    });

    // Mermaid's sandbox security level would render an iframe instead of a direct SVG.
    assert.equal(await page.$eval('.mermaid', node => node.firstElementChild.localName), 'svg');
});

test('the API writes a PDF with at least one page and uses landscape Letter', async t => {
    assert.equal(convert, namedConvert);
    assert.equal(convert, convertMarkdownToPdf);
    const output = join(await tempDirectory(t), 'document.pdf');
    const result = await convert(fixture('document.md'), output, {
        noSandbox, format: 'Letter', landscape: true, css: fixture('print.css'), title: 'Release pipeline'
    });
    assert.deepEqual(result, { success: true, output });
    const pdf = await readFile(output, 'latin1');
    assert.ok(pdf.startsWith('%PDF-'));
    assert.ok([...pdf.matchAll(/\/Type\s*\/Pages\b[^]*?\/Count\s+(\d+)/g)].some(match => Number(match[1]) > 0));
    assert.match(pdf, /\/MediaBox\s*\[0 0 792 612\]/);
    assert.match(pdf, /\/Title\s*\(Release pipeline\)/);
});

test('neither Markdown, HTML nor CSS can send an HTTP request during conversion', async t => {
    const requests = [];
    const server = createServer((request, response) => {
        requests.push(request.url);
        response.writeHead(204).end();
    }).listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const page = await browserPage(t);
    const markdown = (await readFixture('network.md')).replaceAll('{{origin}}', origin);
    const root = await tempDirectory(t);
    const inputDirectory = join(root, 'input');
    for (const directory of [root, inputDirectory]) {
        await mkdir(join(directory, 'assets'), { recursive: true });
        await copyFile(fixture('assets/sample mark.svg'), join(directory, 'assets', 'sample mark.svg'));
    }

    await loadDocument(page, renderMarkdown(markdown, { allowHtml: true }), {
        inputDirectory,
        customCss: `@import url("${origin}/import.css"); body { background-image: url("${origin}/background.png"); }`,
        title: 'Offline', mermaidTheme: 'neutral'
    });
    const imageWidths = await page.$$eval('img', images => images.map(image => image.naturalWidth));
    assert.deepEqual(imageWidths, [0, 24, 0, 0]);
    assert.equal(await page.$$eval('.mermaid > svg', diagrams => diagrams.length), 1);
    assert.deepEqual(requests, []);
});

test('CLI help and version are available without an input file', () => {
    const help = runCli('--help');
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: md2pdf/);
    assert.match(help.stdout, /--no-sandbox/);
    const version = runCli('--version');
    assert.equal(version.status, 0);
    assert.equal(version.stdout.trim(), '2.0.0');
});

test('CLI reports missing input, missing CSS and invalid options', async t => {
    const directory = await tempDirectory(t);
    const missing = join(directory, 'missing.md');
    const errors = [
        [runCli(missing), /Could not read Markdown file.*missing\.md/],
        [runCli(fixture('document.md'), '--css', missing), /Could not read CSS file.*missing\.md/],
        [runCli(fixture('document.md'), '--format', 'invalid'), /Invalid PDF format/],
        [runCli(fixture('document.md'), '--margin-top', '-5mm'), /Invalid top margin/]
    ];
    for (const [run, expected] of errors) {
        assert.equal(run.status, 1);
        assert.match(run.stderr, expected);
    }
});

test('CLI returns the Mermaid parse error without writing a PDF', async t => {
    const output = join(await tempDirectory(t), 'invalid.pdf');
    const result = runCli(fixture('invalid.md'), output, ...(noSandbox ? ['--no-sandbox'] : []));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Mermaid diagram 1:.*Parse error/i);
    await assert.rejects(readFile(output), { code: 'ENOENT' });
});

test('CLI derives an output path without overwriting an extensionless input', async t => {
    const input = join(await tempDirectory(t), 'document');
    const markdown = '# A document\n';
    await writeFile(input, markdown);
    const result = runCli(input, ...(noSandbox ? ['--no-sandbox'] : []));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(input, 'utf8'), markdown);
    assert.match(await readFile(`${input}.pdf`, 'latin1'), /^%PDF-/);
    await assert.rejects(convert(input, input), /Input and output must be different files/);
});
