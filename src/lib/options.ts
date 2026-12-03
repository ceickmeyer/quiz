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
}

export const DEFAULT_OPTIONS: PlayOptions = { ordered: false, retry: DEFAULT_RETRY };

function isPreset(v: string | null): v is RetryPreset {
	return v !== null && v in RETRY_PRESETS;
}

export function readOptions(params: URLSearchParams): PlayOptions {
	const retry = params.get('retry');
	return { ordered: params.get('order') === '1', retry: isPreset(retry) ? retry : DEFAULT_RETRY };
}

/** Query string for the options, leaving out defaults ("" when all are default). */
export function optionsQuery(o: PlayOptions): string {
	const p = new URLSearchParams();
	if (o.ordered) p.set('order', '1');
	if (o.retry !== DEFAULT_RETRY) p.set('retry', o.retry);
	const s = p.toString();
	return s ? `?${s}` : '';
}
