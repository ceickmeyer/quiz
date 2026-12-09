import katex from 'katex';

// Matches $$...$$, \[...\], \(...\), or $...$ (in that priority order).
// Inline $...$ follows the pandoc rule so currency like "$5 and $10" is left alone:
// the opening $ must not be followed by whitespace, the closing $ must not be
// preceded by whitespace or followed by a digit. Use \$ for a literal dollar sign.
// A `code span` listed first wins over math inside it, so `$HOME` stays code.
const MATH_RE =
	/`([^`\n]+)`|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<!\\)\$(?!\s)((?:\\.|[^$\\])+?)(?<!\s)\$(?!\d)/g;

function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** Only web links, site paths, anchors, mailto, and data: images. */
function safeUrl(url: string, image = false): string | null {
	const u = url.trim().replace(/^&lt;|&gt;$/g, '');
	if (/^(https?:|mailto:|\/|#)/i.test(u)) return u;
	if (image && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(u)) return u;
	if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; // relative
	return null;
}

/**
 * Escapes, then applies `code`, ![image](url), [link](url), **bold**, *italic*,
 * __underline__, ~~strike~~, ==highlight==, ^superscript^ and ~subscript~.
 */
function inline(s: string): string {
	const codes: string[] = [];
	return (
		escapeHtml(s)
			// Code spans first, set aside so nothing inside them gets formatted.
			.replace(/`([^`]+)`/g, (_, c) => `\u0001${codes.push(`<code>${c}</code>`) - 1}\u0001`)
			.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (m, alt, url, title) => {
				const u = safeUrl(url, true);
				if (!u) return m;
				return `<img src="${u}" alt="${alt}"${title ? ` title="${title}"` : ''} loading="lazy">`;
			})
			.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
				const u = safeUrl(url);
				return u ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${text}</a>` : m;
			})
			.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
			.replace(/__(.+?)__/g, '<u>$1</u>')
			.replace(/~~(.+?)~~/g, '<s>$1</s>')
			.replace(/==(?!\s)(.+?)(?<!\s)==/g, '<mark>$1</mark>')
			.replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, '$1<em>$2</em>')
			.replace(/\^(?!\s)([^\s^]+?)\^/g, '<sup>$1</sup>')
			.replace(/(?<!~)~(?![\s~])([^\s~]+?)~(?!~)/g, '<sub>$1</sub>')
			.replace(/\u0001(\d+)\u0001/g, (_, i) => codes[+i])
	);
}

/** Converts text with embedded LaTeX into safe HTML. Non-math text is escaped. */
export function renderMath(text: string): string {
	let html = '';
	let last = 0;

	for (const m of text.matchAll(MATH_RE)) {
		html += inline(text.slice(last, m.index).replace(/\\\$/g, '$'));
		const [, code, display1, display2, inline1, inline2] = m;
		last = m.index + m[0].length;
		if (code !== undefined) {
			html += `<code>${escapeHtml(code)}</code>`;
			continue;
		}
		const tex = display1 ?? display2 ?? inline1 ?? inline2;
		html += katex.renderToString(tex, {
			displayMode: display1 !== undefined || display2 !== undefined,
			throwOnError: false
		});
	}

	return html + inline(text.slice(last).replace(/\\\$/g, '$'));
}

// ---------------------------------------------------------------------------
// Block-level rendering for flashcards: a small, safe Markdown dialect.
//
//   paragraphs (single line breaks are kept), - bullet and 1. numbered lists
//   (nested by indentation), ``` code blocks ```, $$display math$$, > quotes,
//   | pipe | tables |, ### headings, --- rules, plus everything inline() does.
// All text is escaped; only the tags produced here (and KaTeX's) reach the page.
// ---------------------------------------------------------------------------

const LIST_RE = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
const FENCE_RE = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function indentWidth(line: string): number {
	return line.match(/^[ \t]*/)![0].replace(/\t/g, '    ').length;
}

function dedentBy(line: string, n: number): string {
	let col = 0;
	let i = 0;
	while (i < line.length && col < n && (line[i] === ' ' || line[i] === '\t')) {
		col += line[i] === '\t' ? 4 : 1;
		i++;
	}
	return line.slice(i);
}

/** Splits a table row on |, but not on \| or a | inside `code` or $math$. */
function splitRow(row: string): string[] {
	let r = row.trim();
	if (r.startsWith('|')) r = r.slice(1);
	if (r.endsWith('|') && !r.endsWith('\\|')) r = r.slice(0, -1);
	const cells: string[] = [];
	let cell = '';
	let code = false;
	let math = false;
	for (let i = 0; i < r.length; i++) {
		const ch = r[i];
		if (ch === '\\' && r[i + 1] === '|') {
			cell += '|';
			i++;
		} else if (ch === '\\' && i + 1 < r.length) {
			cell += ch + r[++i];
		} else if (ch === '`' && !math) {
			code = !code;
			cell += ch;
		} else if (ch === '$' && !code) {
			math = !math;
			cell += ch;
		} else if (ch === '|' && !code && !math) {
			cells.push(cell.trim());
			cell = '';
		} else cell += ch;
	}
	cells.push(cell.trim());
	return cells;
}

const isTableRow = (l: string) => l.includes('|') && l.trim() !== '';

function startsBlock(lines: string[], i: number): boolean {
	const l = lines[i];
	const t = l.trim();
	return (
		FENCE_RE.test(l) ||
		LIST_RE.test(l) ||
		/^#{1,6}\s/.test(t) ||
		/^>/.test(t) ||
		/^(\$\$|\\\[)/.test(t) ||
		/^([-*_])(\s*\1){2,}$/.test(t) ||
		(isTableRow(l) && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1]))
	);
}

function renderBlocks(lines: string[]): string {
	let html = '';
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		const t = line.trim();
		if (!t) {
			i++;
			continue;
		}

		// Code block
		const fence = line.match(FENCE_RE);
		if (fence) {
			const [, pad, mark, lang] = fence;
			const body: string[] = [];
			i++;
			while (i < lines.length && !lines[i].trim().startsWith(mark)) {
				body.push(dedentBy(lines[i], pad.length));
				i++;
			}
			i++; // closing fence
			const cls = lang
				? ` class="language-${escapeHtml(lang)}" data-lang="${escapeHtml(lang)}"`
				: '';
			html += `<pre${cls}><code>${escapeHtml(body.join('\n'))}</code></pre>`;
			continue;
		}

		// Display math: $$ ... $$ or \[ ... \] across one or more lines
		if (/^(\$\$|\\\[)/.test(t)) {
			const close = t.startsWith('$$') ? '$$' : '\\]';
			const body = [t];
			let closed = t.length > 2 && t.endsWith(close);
			i++;
			while (!closed && i < lines.length) {
				body.push(lines[i].trim());
				closed = lines[i].trim().endsWith(close);
				i++;
			}
			html += `<div class="math-block">${renderMath(body.join('\n'))}</div>`;
			continue;
		}

		// Heading
		const h = t.match(/^(#{1,6})\s+(.*)$/);
		if (h) {
			const level = Math.min(h[1].length + 2, 6); // keep them small on a card
			html += `<h${level}>${renderMath(h[2])}</h${level}>`;
			i++;
			continue;
		}

		// Horizontal rule
		if (/^([-*_])(\s*\1){2,}$/.test(t)) {
			html += '<hr>';
			i++;
			continue;
		}

		// Blockquote
		if (t.startsWith('>')) {
			const body: string[] = [];
			while (i < lines.length && lines[i].trim().startsWith('>')) {
				body.push(lines[i].trim().replace(/^>\s?/, ''));
				i++;
			}
			html += `<blockquote>${renderBlocks(body)}</blockquote>`;
			continue;
		}

		// Table
		if (isTableRow(line) && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
			const head = splitRow(line);
			const aligns = splitRow(lines[i + 1]).map((c) =>
				c.startsWith(':') && c.endsWith(':')
					? 'center'
					: c.endsWith(':')
						? 'right'
						: c.startsWith(':')
							? 'left'
							: ''
			);
			const cell = (tag: string, c: string, k: number) =>
				`<${tag}${aligns[k] ? ` style="text-align:${aligns[k]}"` : ''}>${renderMath(c)}</${tag}>`;
			i += 2;
			let rows = '';
			while (i < lines.length && isTableRow(lines[i])) {
				const cells = splitRow(lines[i]);
				rows += `<tr>${head.map((_, k) => cell('td', cells[k] ?? '', k)).join('')}</tr>`;
				i++;
			}
			html += `<div class="table-wrap"><table><thead><tr>${head
				.map((c, k) => cell('th', c, k))
				.join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
			continue;
		}

		// List: items at this indent; anything indented further belongs to an item.
		const li = line.match(LIST_RE);
		if (li) {
			const base = indentWidth(line);
			const ordered = /\d/.test(li[2]);
			const start = ordered ? parseInt(li[2]) : 1;
			let items = '';
			while (i < lines.length) {
				// A blank line between two items of the same list keeps it one list.
				if (!lines[i].trim()) {
					let k = i;
					while (k < lines.length && !lines[k].trim()) k++;
					const n = lines[k]?.match(LIST_RE);
					if (n && indentWidth(lines[k]) === base && /\d/.test(n[2]) === ordered) i = k;
					else break;
				}
				const m = lines[i].match(LIST_RE);
				if (!m || indentWidth(lines[i]) !== base || /\d/.test(m[2]) !== ordered) break;
				const body = [m[3]];
				const contentIndent = base + 1; // children: anything deeper than the marker
				i++;
				while (i < lines.length) {
					const l = lines[i];
					if (!l.trim()) {
						let k = i + 1;
						while (k < lines.length && !lines[k].trim()) k++;
						if (k < lines.length && indentWidth(lines[k]) >= contentIndent) {
							body.push('');
							i++;
							continue;
						}
						break;
					}
					if (indentWidth(l) >= contentIndent) {
						body.push(l);
						i++;
						continue;
					}
					// A lazy continuation line of the item's text.
					if (!startsBlock(lines, i) && body.length === 1) {
						body[0] += '\n' + l.trim();
						i++;
						continue;
					}
					break;
				}
				const rest = body.slice(1);
				const firstLine = rest.find((l) => l.trim());
				const childIndent = firstLine ? indentWidth(firstLine) : 0;
				const inner =
					renderParagraph(body[0]) + renderBlocks(rest.map((l) => dedentBy(l, childIndent)));
				items += `<li>${inner}</li>`;
			}
			html += ordered
				? `<ol${start !== 1 ? ` start="${start}"` : ''}>${items}</ol>`
				: `<ul>${items}</ul>`;
			continue;
		}

		// Paragraph: runs until a blank line or the start of another block.
		const para = [t];
		i++;
		while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
			para.push(lines[i].trim());
			i++;
		}
		html += `<p>${renderParagraph(para.join('\n'))}</p>`;
	}
	return html;
}

/** Inline text with math; single line breaks are kept. */
function renderParagraph(text: string): string {
	return renderMath(text).replace(/\n/g, '<br>');
}

/** Renders flashcard Markdown (see above) into safe HTML. */
export function renderRich(markdown: string): string {
	const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
	const first = lines.find((l) => l.trim());
	const base = first ? indentWidth(first) : 0;
	return renderBlocks(lines.map((l) => dedentBy(l, base)));
}
