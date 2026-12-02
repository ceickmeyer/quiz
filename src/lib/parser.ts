// Parses RemNote-style multiple choice markdown.
//
//   # Quiz Title
//
//   - What is the capital of France? >>A)
//       - Paris            <- first child is the correct answer
//       - Lyon
//       - Marseille
//       - None of the above
//
// Bullets (-, *, +, 1.) and indentation are optional. Lines that are not under a
// ">>A)" question (headings aside) are ignored, so notes can sit between questions.

export interface Question {
	question: string;
	/** choices[answer] is the correct one */
	choices: string[];
	answer: number;
}

export interface Quiz {
	title: string;
	questions: Question[];
}

const QUESTION_RE = /^(.*?)\s*>>\s*A\)\s*(.*)$/i;
const BULLET_RE = /^(?:[-*+•]|\d+[.)]|[A-Za-z][.)])\s+/;

function indentOf(line: string): number {
	const m = line.match(/^[ \t]*/)![0];
	return m.replace(/\t/g, '    ').length;
}

function stripBullet(s: string): string {
	return s.trim().replace(BULLET_RE, '').trim();
}

export function parseQuiz(markdown: string, fallbackTitle = ''): Quiz {
	const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
	let title = '';
	const questions: Question[] = [];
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

	lines.forEach((raw, i) => {
		const line = raw.replace(/\s+$/, '');
		const text = line.trim();
		if (!text) return;

		const h = text.match(/^(#{1,6})\s+(.*)$/);
		if (h) {
			finish();
			if (!title && h[1].length === 1) title = h[2].trim();
			return;
		}

		const q = text.match(QUESTION_RE);
		if (q) {
			finish();
			const question = stripBullet(q[1]);
			if (!question) {
				problems.push(`Line ${i + 1}: ">>A)" with no question in front of it.`);
				return;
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
			if (q[2]) cur.choices.push(...q[2].split(/\s*[;|]\s*/).map(stripBullet).filter(Boolean));
			return;
		}

		if (!cur) return;
		const ind = indentOf(line);
		// Choices are the question's children: indented under it, or (when the question
		// line isn't itself a bullet) lines at the same level, e.g. "Q >>A)" then "- a".
		const isChild =
			ind > cur.indent || (!cur.bulleted && ind === cur.indent && BULLET_RE.test(text));
		if (!isChild) {
			finish();
			return;
		}
		if (cur.choiceIndent === null) cur.choiceIndent = ind;
		if (ind > cur.choiceIndent) return; // grandchildren (notes under a choice) are ignored
		const choice = stripBullet(text);
		if (choice) cur.choices.push(choice);
	});
	finish();

	if (problems.length) throw new Error(problems.join('\n'));
	if (questions.length === 0) {
		throw new Error('No questions found. Each question needs ">>A)" after it, with the choices underneath (correct one first).');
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
