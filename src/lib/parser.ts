// Parses RemNote-style markdown into a deck of multiple choice questions and/or
// flashcards. Both kinds can live in the same deck.
//
//   # Deck Title
//
//   - What is the capital of France? >>A)
//       - Paris            <- first child is the correct answer
//       - Lyon
//       - Marseille
//
//   - Mitochondria >> Organelle that makes most of the cell's ATP
//
//   - Steps of mitosis >>>          <- ">>>" (or ">>" with nothing after it):
//       1. Prophase                    the indented lines underneath are the back,
//       2. Metaphase                   with full formatting (lists, code, tables,
//       3. Anaphase                    $$math$$, images, quotes...)
//       4. Telophase
//
// In a multi-line card, a "---" line at the back's own indent splits it: the lines
// above it are added to the front, the lines below are the back.
//
// Bullets (-, *, +, 1.) and indentation are optional on the question/card line.
// Other lines (headings aside) are ignored, so notes can sit between items.

export interface Question {
	kind?: 'mc';
	question: string;
	/** choices[answer] is the correct one */
	choices: string[];
	answer: number;
}

export interface Card {
	kind: 'card';
	/** Rich markdown (see renderRich) */
	front: string;
	back: string;
}

export type Item = Question | Card;

export interface Quiz {
	title: string;
	/** Named "questions" for compatibility with saved decks; holds cards too. */
	questions: Item[];
}

export const isCard = (item: Item): item is Card => item.kind === 'card';

export function countKinds(items: Item[] | undefined) {
	const cards = (items ?? []).filter(isCard).length;
	return { cards, questions: (items?.length ?? 0) - cards };
}

/** "12 questions · 30 cards", "1 card", ... for a deck of `total` items. */
export function countLabel(total: number, cards: number): string {
	const questions = total - cards;
	const parts: string[] = [];
	if (questions || !cards) parts.push(`${questions} question${questions === 1 ? '' : 's'}`);
	if (cards) parts.push(`${cards} card${cards === 1 ? '' : 's'}`);
	return parts.join(' · ');
}

const QUESTION_RE = /^(.*?)\s*>>\s*A\)\s*(.*)$/i;
// "front >> back", "front >>> " or "front >>" (back underneath). Not ">>A)".
const CARD_RE = /^(.*?[^\s>])\s*(>>>?)(?!>)\s*(.*)$/;
const BULLET_RE = /^(?:[-*+•]|\d+[.)]|[A-Za-z][.)])\s+/;
const FENCE_RE = /^(`{3,}|~{3,})/;

function indentOf(line: string): number {
	const m = line.match(/^[ \t]*/)![0];
	return m.replace(/\t/g, '    ').length;
}

function stripBullet(s: string): string {
	return s.trim().replace(BULLET_RE, '').trim();
}

/** Removes `n` columns of leading indentation (tabs count as 4). */
function dedent(line: string, n: number): string {
	let col = 0;
	let i = 0;
	while (i < line.length && col < n && (line[i] === ' ' || line[i] === '\t')) {
		col += line[i] === '\t' ? 4 : 1;
		i++;
	}
	return line.slice(i);
}

/**
 * Finds a card marker outside of inline code and math, so `a >> b` in code is safe.
 * `back` is undefined when the back is on the lines underneath.
 */
function matchCard(text: string): { front: string; marker: string; back?: string } | null {
	// Blank out code spans and math (same length) so markers inside them don't count.
	const masked = text.replace(/`[^`]*`|\$\$[\s\S]*?\$\$|(?<!\\)\$[^$]*\$/g, (m) =>
		'\u0000'.repeat(m.length)
	);
	const m = masked.match(CARD_RE);
	if (!m) return null;
	const at = m[1].length + masked.slice(m[1].length).indexOf(m[2]);
	const back = text.slice(at + m[2].length).trim();
	return { front: text.slice(0, m[1].length), marker: m[2], back: back || undefined };
}

export function parseQuiz(markdown: string, fallbackTitle = ''): Quiz {
	const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
	let title = '';
	const questions: Item[] = [];
	const problems: string[] = [];

	let cur: {
		question: string;
		indent: number;
		bulleted: boolean;
		choiceIndent: number | null;
		choices: string[];
		line: number;
	} | null = null;

	const finish = () => {
		if (!cur) return;
		if (cur.choices.length < 2) {
			problems.push(`Line ${cur.line}: "${cur.question}" needs at least 2 choices.`);
		} else {
			questions.push({ question: cur.question, choices: cur.choices, answer: 0 });
		}
		cur = null;
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].replace(/\s+$/, '');
		const text = line.trim();
		if (!text) continue;

		const h = text.match(/^(#{1,6})\s+(.*)$/);
		if (h) {
			finish();
			if (!title && h[1].length === 1) title = h[2].trim();
			continue;
		}

		const q = text.match(QUESTION_RE);
		if (q) {
			finish();
			const question = stripBullet(q[1]);
			if (!question) {
				problems.push(`Line ${i + 1}: ">>A)" with no question in front of it.`);
				continue;
			}
			cur = {
				question,
				indent: indentOf(line),
				bulleted: BULLET_RE.test(q[1].trim()),
				choiceIndent: null,
				choices: [],
				line: i + 1
			};
			// Inline choices after the marker: "Q >>A) right; wrong; wrong"
			if (q[2])
				cur.choices.push(
					...q[2]
						.split(/\s*[;|]\s*/)
						.map(stripBullet)
						.filter(Boolean)
				);
			continue;
		}

		const ind = indentOf(line);
		// A card line, unless it's a choice line under the current question.
		const c = cur && ind > cur.indent ? null : matchCard(text);
		if (c) {
			finish();
			const front = stripBullet(c.front);
			const startLine = i + 1;
			if (!front) {
				problems.push(`Line ${startLine}: "${c.marker}" with no front before it.`);
				continue;
			}
			// Everything indented under the card line belongs to it (blank lines too, as
			// long as more indented lines follow). Unbulleted cards may instead put the
			// back on the following lines, up to a blank line.
			const body: string[] = [];
			let j = i + 1;
			let inFence = false;
			for (; j < lines.length; j++) {
				const l = lines[j].replace(/\s+$/, '');
				if (!l.trim()) {
					if (inFence) {
						body.push('');
						continue;
					}
					let k = j + 1;
					while (k < lines.length && !lines[k].trim()) k++;
					if (k < lines.length && indentOf(lines[k]) > ind) {
						body.push('');
						continue;
					}
					break;
				}
				const deeper = indentOf(l) > ind;
				const sameLevelBack =
					!deeper &&
					!BULLET_RE.test(text) &&
					c.back === undefined &&
					indentOf(l) === ind &&
					!/^#{1,6}\s/.test(l.trim()) &&
					!QUESTION_RE.test(l) &&
					!matchCard(l.trim());
				if (!deeper && !sameLevelBack && !inFence) break;
				if (FENCE_RE.test(l.trim())) inFence = !inFence;
				body.push(l);
			}
			i = j - 1;

			const firstLine = body.find((l) => l.trim());
			const base = firstLine ? indentOf(firstLine) : 0;
			let children = body.map((l) => dedent(l, base));
			while (children.length && !children[children.length - 1].trim()) children.pop();

			let frontText = front;
			let back = c.back ?? '';
			if (c.back === undefined) {
				// A "---" at the top level of the children splits extra front from the back.
				let fence = false;
				const split = children.findIndex((l) => {
					if (FENCE_RE.test(l.trim())) fence = !fence;
					return !fence && /^-{3,}$/.test(l);
				});
				if (split >= 0) {
					const more = children.slice(0, split).join('\n').trim();
					if (more) frontText += '\n\n' + more;
					children = children.slice(split + 1);
				}
				back = children.join('\n').replace(/^\n+|\s+$/g, '');
			} else if (children.length) {
				// "front >> back" with more lines underneath: they continue the back.
				back += '\n\n' + children.join('\n').trim();
			}
			if (!back.trim()) {
				problems.push(`Line ${startLine}: card "${front}" has no back.`);
				continue;
			}
			questions.push({ kind: 'card', front: frontText, back });
			continue;
		}

		if (!cur) continue;
		// Choices are the question's children: indented under it, or (when the question
		// line isn't itself a bullet) lines at the same level, e.g. "Q >>A)" then "- a".
		const isChild =
			ind > cur.indent || (!cur.bulleted && ind === cur.indent && BULLET_RE.test(text));
		if (!isChild) {
			finish();
			continue;
		}
		if (cur.choiceIndent === null) cur.choiceIndent = ind;
		if (ind > cur.choiceIndent) continue; // grandchildren (notes under a choice) are ignored
		const choice = stripBullet(text);
		if (choice) cur.choices.push(choice);
	}
	finish();

	if (problems.length) throw new Error(problems.join('\n'));
	if (questions.length === 0) {
		throw new Error(
			'Nothing found. A multiple choice question ends in ">>A)" with its choices underneath (correct one first); a flashcard is "front >> back".'
		);
	}

	return { title: title || fallbackTitle.trim() || 'Untitled Quiz', questions };
}

/** "All of the above" / "None of the above" style choices stay at the bottom. */
export function isPinned(choice: string): boolean {
	return /\b(all|none|both|neither)\s+of\s+(the\s+)?(above|these)\b/i.test(choice);
}

export function shuffle<T>(arr: T[]): T[] {
	const a = arr.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

/** Returns choice indices in display order: shuffled, pinned ones last in original order. */
export function shuffledChoiceOrder(q: Question): number[] {
	const idx = q.choices.map((_, i) => i);
	const free = idx.filter((i) => !isPinned(q.choices[i]));
	const pinned = idx.filter((i) => isPinned(q.choices[i]));
	return [...shuffle(free), ...pinned];
}

export function generateSlug(title: string): string {
	const base = title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40);
	const suffix = Math.random().toString(36).slice(2, 6);
	return `${base || 'quiz'}-${suffix}`;
}
