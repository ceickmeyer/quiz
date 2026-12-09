/** Play options, carried in the quiz URL so a shared link keeps them. */

export type RetryPreset = 'spaced' | 'quick' | 'thorough' | 'end';

export const RETRY_PRESETS: Record<RetryPreset, { label: string; hint: string; gaps: number[] }> = {
	spaced: { label: 'Spaced', hint: 'Back after 3, then after 8', gaps: [3, 8] },
	quick: { label: 'Quick', hint: 'Back once, after 3', gaps: [3] },
	thorough: { label: 'Thorough', hint: 'Back after 2, 5, then 10', gaps: [2, 5, 10] },
	end: { label: 'At the end', hint: 'Back once, at the end', gaps: [Infinity] }
};

export const DEFAULT_RETRY: RetryPreset = 'spaced';

export interface PlayOptions {
	ordered: boolean;
	retry: RetryPreset;
	/** Ask only this many questions, drawn at random (0 = all). A draw is always shuffled. */
	count: number;
}

export const DEFAULT_OPTIONS: PlayOptions = { ordered: false, retry: DEFAULT_RETRY, count: 0 };

/** Quick picks for quiz length; ones at or above the quiz's size are hidden. */
export const COUNT_PRESETS = [10, 20, 30, 50];

function isPreset(v: string | null): v is RetryPreset {
	return v !== null && v in RETRY_PRESETS;
}

export function readOptions(params: URLSearchParams): PlayOptions {
	const retry = params.get('retry');
	const n = Math.floor(Number(params.get('n')));
	const count = Number.isFinite(n) && n > 0 ? n : 0;
	return {
		ordered: !count && params.get('order') === '1',
		retry: isPreset(retry) ? retry : DEFAULT_RETRY,
		count
	};
}

/** Query string for the options, leaving out defaults ("" when all are default). */
export function optionsQuery(o: PlayOptions): string {
	const p = new URLSearchParams();
	if (o.count > 0) p.set('n', String(o.count));
	else if (o.ordered) p.set('order', '1');
	if (o.retry !== DEFAULT_RETRY) p.set('retry', o.retry);
	const s = p.toString();
	return s ? `?${s}` : '';
}

/** True when `o` draws a random subset of a quiz with `total` questions. */
export const isDraw = (o: PlayOptions, total: number) => o.count > 0 && o.count < total;
