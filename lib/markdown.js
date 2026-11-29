import { Marked } from 'marked';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, character => entities[character]);
}

export function renderMarkdown(markdown, { allowHtml = false } = {}) {
    const diagrams = [];
    const parser = new Marked({
        renderer: {
            code({ lang, text }) {
                if (lang?.trim().split(/\s+/, 1)[0] !== 'mermaid') return false;
                const index = diagrams.push(text);
                return `<div class="mermaid" id="md2pdf-diagram-${index}"></div>\n`;
            },
            html({ text }) {
                return allowHtml ? text : escapeHtml(text);
            },
            link({ href, tokens }) {
                if (/^(?:https?:|mailto:|#)/i.test(href)) return false;
                return this.parser.parseInline(tokens);
            }
        }
    });

    return { html: parser.parse(markdown), diagrams };
}
