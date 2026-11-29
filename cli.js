#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';
import { convert } from './index.js';

const program = new Command();

const packageJson = JSON.parse(
    readFileSync(new URL('./package.json', import.meta.url), 'utf8')
);

program
    .name('md2pdf')
    .description('Convert Markdown with Mermaid diagrams to PDF offline')
    .version(packageJson.version)
    .argument('<input>', 'Input Markdown file path')
    .argument('[output]', 'Output PDF path (defaults to the input path with a .pdf extension)')
    .option('-f, --format <format>', 'Paper format: A0 to A6, Letter, Legal, Tabloid or Ledger', 'A4')
    .option('-t, --theme <theme>', 'Mermaid theme: default, neutral, dark, forest or base', 'neutral')
    .option('--landscape', 'Print in landscape orientation')
    .option('--margin-top <length>', 'Top margin', '20mm')
    .option('--margin-right <length>', 'Right margin', '15mm')
    .option('--margin-bottom <length>', 'Bottom margin', '20mm')
    .option('--margin-left <length>', 'Left margin', '15mm')
    .option('--css <file>', 'Append a custom stylesheet')
    .option('--title <title>', 'PDF document title', 'Markdown to PDF')
    .option('--allow-html', 'Render raw Markdown HTML (scripts remain disabled)')
    .option('--no-sandbox', 'Disable the Chrome sandbox (trusted input only)')
    .action(async (input, output, options) => {
        const outputPath = resolve(output ?? `${input.replace(/\.(?:md|markdown)$/i, '')}.pdf`);
        await convert(input, outputPath, {
            format: options.format,
            mermaidTheme: options.theme,
            landscape: options.landscape,
            css: options.css,
            title: options.title,
            allowHtml: options.allowHtml,
            noSandbox: options.sandbox === false,
            margin: {
                top: options.marginTop,
                right: options.marginRight,
                bottom: options.marginBottom,
                left: options.marginLeft
            }
        });
        console.log(`Created ${outputPath}`);
    });

try {
    await program.parseAsync();
} catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
}
