# Changelog

## 2.0.0

### Added

- `convert(input, output, options)` for Node.js. The existing named and default exports are still aliases.
- Landscape orientation, custom print CSS and a PDF metadata title.
- Automated tests and linting on Node.js 22 and 24, plus a tag-based npm Trusted Publishing workflow with provenance.

### Changed

- Node.js 22.12 is now the minimum supported version.
- Mermaid 12 is installed as an npm dependency. Conversion does not use a CDN, Google Fonts or remote assets. Relative image paths are confined to the Markdown file's directory.
- Code blocks are escaped, raw HTML is escaped unless enabled explicitly, and Mermaid runs in strict mode. Chrome runs sandboxed unless `--no-sandbox` is set.
- Invalid diagrams fail with Mermaid's error message. The CLI no longer risks overwriting an extensionless input when deriving a PDF output path.
- Removed the `--color`, `--font` and `--font-size` options and the corresponding `primaryColor`, `fontFamily` and `fontSize` API settings. Use a custom stylesheet instead.
