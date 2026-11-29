# Mermaid Markdown to PDF Converter

[![CI](https://github.com/nayzo/mermaid-md-to-pdf-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/nayzo/mermaid-md-to-pdf-converter/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/mermaid-md-to-pdf-converter)](https://www.npmjs.com/package/mermaid-md-to-pdf-converter)
[![npm downloads](https://img.shields.io/npm/dm/mermaid-md-to-pdf-converter)](https://www.npmjs.com/package/mermaid-md-to-pdf-converter)
[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Convert Markdown with fenced Mermaid diagrams to PDF without a network connection at conversion time.

## Installation

Requires Node.js 22.12 or newer. Puppeteer downloads Chrome during installation. On Linux, Chrome also needs its [system libraries and sandbox support](https://pptr.dev/troubleshooting).

```sh
# Run without installing globally
npx mermaid-md-to-pdf-converter document.md

# Install globally and run the CLI
npm install --global mermaid-md-to-pdf-converter
md2pdf document.md

# Install in a project for the CLI or Node.js API
npm install mermaid-md-to-pdf-converter
npx md2pdf document.md
```

To use an existing Chrome installation, set `PUPPETEER_SKIP_DOWNLOAD=true` during installation and `PUPPETEER_EXECUTABLE_PATH` to its executable when running `md2pdf`.

## CLI

```sh
md2pdf <input> [output] [options]
```

When `output` is omitted, `report.md` and `report.markdown` become `report.pdf` next to the input. For other filenames, `.pdf` is appended. On failure, the CLI writes an error to stderr and exits with a nonzero status. If Mermaid cannot render a diagram, the error identifies the diagram and includes Mermaid's message.

| CLI option | API option | Default | Description |
| --- | --- | --- | --- |
| `-f, --format <format>` | `format` | `A4` | `A0` to `A6`, `Letter`, `Legal`, `Tabloid` or `Ledger` |
| `--landscape` | `landscape` | `false` | Print in landscape orientation |
| `--margin-top`, `--margin-bottom` | `margin.top`, `margin.bottom` | `20mm` | Vertical margins |
| `--margin-left`, `--margin-right` | `margin.left`, `margin.right` | `15mm` | Horizontal margins |
| `-t, --theme <theme>` | `mermaidTheme` | `neutral` | `default`, `neutral`, `dark`, `forest` or `base` |
| `--css <file>` | `css` | None | Append a stylesheet to the built-in print styles |
| `--title <title>` | `title` | `Markdown to PDF` | Set the PDF metadata title |
| `--allow-html` | `allowHtml` | `false` | Render raw HTML with scripts still blocked |
| `--no-sandbox` | `noSandbox` | `false` | Disable the Chrome sandbox for trusted input only |

Margins accept non-negative lengths in `px`, `mm`, `cm` or `in`. Unitless values are pixels. Run `md2pdf --help` for all CLI options.

```sh
md2pdf document.md report.pdf --format Letter --landscape --margin-top 12mm --theme forest --title "Release pipeline" --css print.css
```

## Node.js API

```js
import { convert } from 'mermaid-md-to-pdf-converter';

const result = await convert('document.md', 'report.pdf', {
    format: 'Letter',
    landscape: true,
    margin: { top: '12mm', bottom: '12mm' },
    mermaidTheme: 'forest',
    css: 'print.css',
    title: 'Release pipeline'
});

console.log(result.output);
```

`convert(input, output, options?)` takes file paths and returns a Promise that resolves to `{ success: true, output }`, where `output` is the provided path. It rejects with an error on failure. The default export and `convertMarkdownToPdf` remain aliases for `convert`.

## Example Markdown

````markdown
# Release pipeline

```mermaid
flowchart LR
    A[Draft] --> B[Review]
    B --> C[Publish]
```

![Project logo](assets/logo.png)
````

Put `logo.png` in the `assets` directory next to the Markdown file and run `md2pdf document.md`. See the [example fixture](https://github.com/nayzo/mermaid-md-to-pdf-converter/blob/main/test/fixtures/document.md) for a complete example with a local image.

## Security and offline rendering

- Code fences render as text. Raw Markdown HTML is escaped by default; `--allow-html` permits static HTML markup. Scripts, inline event handlers, frames and form submissions remain blocked. Mermaid uses `securityLevel: 'strict'`.
- Chrome's sandbox is on by default. If a Docker or CI environment cannot run it, prefer configuring sandbox support. Use `--no-sandbox` only in an isolated environment with trusted input.
- Mermaid is loaded from the installed package. The page is offline and requests are intercepted. Remote images, fonts, stylesheets and scripts are not fetched. HTTP(S) and `mailto:` links can remain clickable in the resulting PDF; opening a link in a PDF viewer is outside the conversion.
- Image paths are relative to the Markdown file, including image URLs in custom CSS. Images must be inside the Markdown file's directory or a subdirectory; links to files outside it are blocked. Absolute filesystem paths and `file:` URLs are not supported. Embedded `data:` images are allowed.

## Development

Use the latest patch release of Node.js 22 or 24. ESLint requires at least Node.js 22.13 on the Node.js 22 line.

```sh
npm ci
npm run lint
npm test
```

On systems where Chrome's sandbox is unavailable, `MD2PDF_TEST_NO_SANDBOX=1 npm test` disables it for tests using the repository fixtures. This variable does not change the CLI or API default.

## Releases

The release workflow uses [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC) with provenance. The publish job runs only after the test matrix passes and requires the Git tag to match `v` followed by the version in `package.json`.

For a new package, a maintainer must publish an initial version from an authenticated local session before npm can register a trusted publisher. Then configure the `npm` GitHub environment and register `nayzo/mermaid-md-to-pdf-converter`, workflow `ci.yml`, and environment `npm` in the package's Trusted Publisher settings. Allow `npm publish` for that publisher.

## License

[MIT](LICENSE)
