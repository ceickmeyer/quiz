<script lang="ts">
	import { onMount } from 'svelte';
	import { shuffle, shuffledChoiceOrder, type Quiz } from '$lib/parser';
	import { DEFAULT_OPTIONS, RETRY_PRESETS, isDraw, type PlayOptions } from '$lib/options';
	import { renderMath } from '$lib/math';
	import Ink from '$lib/Ink.svelte';
	import {
		correctSound,
		finishSound,
		setSound,
		tapSound,
		unlockAudio,
		wrongSound
	} from '$lib/sound';

	let {
		quiz,
		backHref = '/',
		options = DEFAULT_OPTIONS
	}: { quiz: Quiz; backHref?: string; options?: PlayOptions } = $props();

	const AUTO_ADVANCE_MS = 1100;
	// Ignore choice taps briefly when a new card appears, so a stray double-tap
	// from the previous question doesn't land on the next one.
	const INPUT_LOCK_MS = 400;
	const drawing = $derived(isDraw(options, quiz.questions.length));
	const ordered = $derived(options.ordered && !drawing);
	// Expanding-retrieval ladder for missed questions, e.g. [3, 8]: after a miss, show it
	// again after 3 other cards; once it's right there, once more after 8; then it's done.
	// Missing it again at any point drops it back to the first step.
	const RETRY_GAPS = $derived(RETRY_PRESETS[options.retry].gaps);

	let pool = $state<number[]>([]); // question indices in this round
	let queue = $state<number[]>([]); // queue[0] is the current question
	let order = $state<number[]>([]); // display order of current choices
	let picked = $state<number | null>(null);
	let missed = $state<number[]>([]); // ever missed this round (unique)
	let step = $state<Record<number, number>>({}); // next RETRY_GAPS index for a missed question
	let done = $state(false);
	let soundOn = $state(true);
	let advanceTimer: ReturnType<typeof setTimeout> | null = null;
	let cardKey = $state(0);
	let readyAt = 0;
	let ink = $state<string[]>([]);

	const current = $derived(queue.length ? quiz.questions[queue[0]] : null);
	const answered = $derived(picked !== null);
	const wasRight = $derived(current && picked === current.answer);
	// True when this answer takes the current question out of the queue for good.
	const finishing = $derived(
		!!(answered && wasRight) &&
			(!(queue[0] in step) || step[queue[0]] >= RETRY_GAPS.length || queue.length === 1)
	);
	// Counted as done the moment it's finished, so the bar reacts immediately.
	const mastered = $derived(pool.length - queue.length + (finishing ? 1 : 0));
	// Missed and still waiting to come back around.
	const toRetry = $derived(
		missed.filter((q) => queue.includes(q) && !(finishing && q === queue[0])).length
	);
	const pending = $derived(pool.length - mastered - toRetry);
	const isRetry = $derived(queue.length > 0 && missed.includes(queue[0]));
	const firstTry = $derived(pool.length - missed.length);
	const pct = $derived(Math.round((firstTry / Math.max(pool.length, 1)) * 100));

	onMount(() => {
		soundOn = localStorage.getItem('quiz-sound') !== 'off';
		setSound(soundOn);
		start(fullRound());
	});

	/** Every question, or a fresh random draw of `options.count` of them. */
	function fullRound(): number[] {
		const all = quiz.questions.map((_, i) => i);
		return drawing ? shuffle(all).slice(0, options.count) : all;
	}

	function start(indices: number[]) {
		clearTimer();
		pool = indices;
		queue = ordered ? [...indices].sort((a, b) => a - b) : shuffle(indices);
		missed = [];
		step = {};
		done = false;
		showCurrent();
	}

	function showCurrent() {
		picked = null;
		cardKey++;
		readyAt = performance.now() + INPUT_LOCK_MS;
		order = queue.length ? shuffledChoiceOrder(quiz.questions[queue[0]]) : [];
	}

	function clearTimer() {
		if (advanceTimer) clearTimeout(advanceTimer);
		advanceTimer = null;
	}

	function choose(choice: number) {
		if (answered || !current || performance.now() < readyAt) return;
		unlockAudio();
		picked = choice;
		if (choice === current.answer) {
			correctSound();
			advanceTimer = setTimeout(next, AUTO_ADVANCE_MS);
		} else {
			wrongSound();
			if (!missed.includes(queue[0])) missed = [...missed, queue[0]];
		}
	}

	function next() {
		if (!answered || !current) return;
		clearTimer();
		const [head, ...rest] = queue;
		let gap: number | null = null;
		if (!wasRight) {
			step[head] = 1;
			gap = RETRY_GAPS[0];
		} else if (!finishing) {
			gap = RETRY_GAPS[step[head]++];
		}
		queue = gap === null ? rest : [...rest.slice(0, gap), head, ...rest.slice(gap)];
		if (queue.length === 0) {
			done = true;
			finishSound();
		} else {
			tapSound();
			showCurrent();
		}
	}

	function toggleSound() {
		soundOn = !soundOn;
		setSound(soundOn);
		localStorage.setItem('quiz-sound', soundOn ? 'on' : 'off');
		if (soundOn) tapSound();
	}

	function onKey(e: KeyboardEvent) {
		if (done || !current) return;
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (!answered) {
			let n = -1;
			if (/^[1-9]$/.test(e.key)) n = Number(e.key) - 1;
			else if (/^[a-i]$/i.test(e.key)) n = e.key.toLowerCase().charCodeAt(0) - 97;
			if (n >= 0 && n < order.length) {
				e.preventDefault();
				choose(order[n]);
			}
		} else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
			e.preventDefault();
			next();
		}
	}

	function stateOf(choice: number): string {
		if (!answered || !current) return '';
		if (choice === current.answer) return 'right';
		if (choice === picked) return 'wrong';
		return 'dim';
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="player">
	<Ink clearKey={done ? 'done' : cardKey} bind:strokes={ink} />
	<header>
		<a class="back" href={backHref}>‹ {backHref === '/' ? 'Quizzes' : 'Back'}</a>
		<h1>{quiz.title}</h1>
		{#if ink.length}
			<button class="icon-btn" onclick={() => (ink = [])} aria-label="Erase writing" title="Erase writing">
				🧽
			</button>
		{/if}
		<button
			class="icon-btn"
			onclick={toggleSound}
			aria-label={soundOn ? 'Mute sounds' : 'Unmute sounds'}
			title={soundOn ? 'Mute' : 'Unmute'}
		>
			{soundOn ? '🔊' : '🔇'}
		</button>
	</header>

	<div
		class="progress"
		class:dense={pool.length > 60}
		role="img"
		aria-label="{mastered} done, {toRetry} to retry, {pending} not asked yet"
	>
		{#each pool as _, i (i)}
			<div class="seg {i < mastered ? 'good' : i < mastered + toRetry ? 'bad' : ''}"></div>
		{/each}
	</div>
	<div class="stats">
		<span class="legend">
			<span><i class="dot good"></i>{mastered} done</span>
			{#if toRetry}<span><i class="dot bad"></i>{toRetry} to retry</span>{/if}
			{#if pending}<span><i class="dot"></i>{pending} not asked</span>{/if}
		</span>
		<span
			>{drawing ? `${options.count} of ${quiz.questions.length}` : ordered ? 'In order' : 'Shuffled'} · {RETRY_PRESETS[
				options.retry
			].label} retries</span
		>
	</div>

	{#if done}
		<section class="card results">
			<h2>
				{firstTry === pool.length ? 'Perfect! 🎉' : pct >= 80 ? 'Great job!' : 'All done!'}
			</h2>

			<div class="ring" style="--pct: {pct}">
				<svg viewBox="0 0 120 120" aria-hidden="true">
					<circle class="track" cx="60" cy="60" r="52" />
					<circle class="fill" cx="60" cy="60" r="52" pathLength="100" />
				</svg>
				<div class="ring-text">
					<span class="frac"><strong>{firstTry}</strong>/{pool.length}</span>
					<span class="pct">{pct}%</span>
				</div>
			</div>
			<p class="score">correct on the first try</p>
			{#if missed.length}
				<p class="sub">
					{missed.length}
					{missed.length === 1 ? 'question' : 'questions'} needed another try
				</p>
			{/if}

			{#if missed.length}
				<h3>Ones to review</h3>
				<ul class="missed">
					{#each missed as qi (qi)}
						{@const q = quiz.questions[qi]}
						<li>
							<div class="mq">{@html renderMath(q.question)}</div>
							<div class="ma">{@html renderMath(q.choices[q.answer])}</div>
						</li>
					{/each}
				</ul>
			{/if}

			<div class="actions">
				{#if missed.length}
					<button class="btn btn-primary" onclick={() => start([...missed])}>
						Practice the {missed.length} missed
					</button>
				{/if}
				<button
					class="btn {missed.length ? 'btn-ghost' : 'btn-primary'}"
					onclick={() => start(fullRound())}
				>
					{drawing ? `New ${options.count}` : 'Start over'}
				</button>
				<a class="btn btn-ghost" href={backHref}>All quizzes</a>
			</div>
		</section>
	{:else if current}
		{#key cardKey}
			<section class="card question-card">
				{#if isRetry && !answered}
					<div class="retry-tag">Try again</div>
				{/if}
				<div class="question">{@html renderMath(current.question)}</div>

				<div class="choices">
					{#each order as ci, n (ci)}
						<button
							class="choice {stateOf(ci)}"
							onclick={() => choose(ci)}
							disabled={answered && ci !== picked && ci !== current.answer}
							aria-pressed={picked === ci}
						>
							<span class="letter">
								{#if stateOf(ci) === 'right'}✓{:else if stateOf(ci) === 'wrong'}✕{:else}{String.fromCharCode(
										65 + n
									)}{/if}
							</span>
							<span class="text">{@html renderMath(current.choices[ci])}</span>
						</button>
					{/each}
				</div>

				<div class="feedback" class:show={answered}>
					{#if answered}
						{#if wasRight}
							<span class="msg good">Correct!</span>
							<button class="btn btn-ghost" onclick={next}>Next ›</button>
						{:else}
							<span class="msg bad">Not quite. It'll come back around.</span>
							<button class="btn btn-primary" onclick={next}>Continue ›</button>
						{/if}
					{/if}
				</div>
			</section>
		{/key}
	{/if}
</div>

<style>
	.player {
		position: relative;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
		max-width: 820px;
		margin: 0 auto;
		padding: 1rem 1.25rem 2.5rem;
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}

	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.9rem;
	}

	h1 {
		flex: 1;
		font-size: 1.2rem;
		font-weight: 650;
		text-align: center;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.icon-btn {
		width: 48px;
		height: 48px;
		border-radius: 12px;
		font-size: 1.3rem;
		display: grid;
		place-items: center;
	}

	.icon-btn:active {
		background: rgb(0 0 0 / 0.05);
	}

	.progress {
		display: flex;
		gap: 3px;
		height: 10px;
		border-radius: 99px;
		overflow: hidden;
	}

	.progress.dense {
		gap: 0;
	}

	.seg {
		flex: 1;
		background: var(--line);
		transition: background-color 0.35s ease;
	}

	.seg.good,
	.dot.good {
		background: var(--good);
	}

	.seg.bad,
	.dot.bad {
		background: var(--bad);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
	}

	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--line);
	}

	.stats {
		display: flex;
		justify-content: space-between;
		color: var(--muted);
		font-size: 0.9rem;
		margin: 0.5rem 0.2rem 1.25rem;
		font-variant-numeric: tabular-nums;
	}

	.card {
		background: var(--card);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		padding: clamp(1.25rem, 4vw, 2.25rem);
		animation: rise 0.28s ease-out;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}

	.retry-tag {
		display: inline-block;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: 0.8rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		padding: 0.25rem 0.6rem;
		border-radius: 99px;
		margin-bottom: 0.8rem;
	}

	.question {
		font-size: clamp(1.3rem, 3.2vw, 1.75rem);
		font-weight: 600;
		line-height: 1.35;
		letter-spacing: -0.01em;
		margin-bottom: 1.5rem;
	}

	.choices {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
	}

	.choice {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 64px;
		padding: 0.8rem 1rem;
		text-align: left;
		background: var(--bg);
		border: 2px solid transparent;
		border-radius: 14px;
		font-size: clamp(1.05rem, 2.4vw, 1.2rem);
		line-height: 1.3;
		user-select: none;
		-webkit-user-select: none;
		transition:
			background 0.15s,
			border-color 0.15s,
			opacity 0.2s,
			transform 0.08s;
	}

	.choice:active:not(:disabled) {
		transform: scale(0.985);
		background: var(--accent-soft);
	}

	@media (hover: hover) {
		.choice:hover:not(:disabled):not(.right):not(.wrong) {
			border-color: var(--accent-soft);
		}
	}

	.letter {
		flex-shrink: 0;
		width: 36px;
		height: 36px;
		border-radius: 10px;
		display: grid;
		place-items: center;
		background: var(--card);
		color: var(--muted);
		font-weight: 700;
		font-size: 0.95rem;
		box-shadow: inset 0 0 0 1.5px var(--line);
	}

	.text {
		flex: 1;
	}

	.text :global(.katex),
	.question :global(.katex) {
		font-size: 1.25em;
	}

	.choice.right {
		background: var(--good-soft);
		border-color: var(--good);
		animation: pop 0.3s ease-out;
	}

	.choice.right .letter {
		background: var(--good);
		color: white;
		box-shadow: none;
	}

	.choice.wrong {
		background: var(--bad-soft);
		border-color: var(--bad);
		animation: shake 0.35s ease-out;
	}

	.choice.wrong .letter {
		background: var(--bad);
		color: white;
		box-shadow: none;
	}

	.choice.dim,
	.choice:disabled {
		opacity: 0.45;
	}

	.choice.right:disabled,
	.choice.wrong:disabled {
		opacity: 1;
	}

	@keyframes pop {
		50% {
			transform: scale(1.02);
		}
	}

	@keyframes shake {
		20%,
		60% {
			transform: translateX(-5px);
		}
		40%,
		80% {
			transform: translateX(5px);
		}
	}

	.feedback {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 52px;
		margin-top: 1.25rem;
		opacity: 0;
		transition: opacity 0.2s;
	}

	.feedback.show {
		opacity: 1;
	}

	.msg {
		font-weight: 650;
		font-size: 1.1rem;
	}

	.good {
		color: var(--good);
	}

	.bad {
		color: var(--bad);
	}

	.results {
		text-align: center;
	}

	.results h2 {
		font-size: 1.8rem;
		margin-bottom: 1.25rem;
	}

	.ring {
		position: relative;
		width: 180px;
		height: 180px;
		margin: 0 auto 0.75rem;
	}

	.ring svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}

	.ring circle {
		fill: none;
		stroke-width: 11;
	}

	.track {
		stroke: var(--line);
	}

	.fill {
		stroke: var(--good);
		stroke-linecap: round;
		stroke-dasharray: calc(var(--pct) * 1) 100;
		animation: sweep 0.9s ease-out;
	}

	@keyframes sweep {
		from {
			stroke-dasharray: 0 100;
		}
	}

	.ring-text {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font-variant-numeric: tabular-nums;
	}

	.frac {
		font-size: 2.6rem;
		color: var(--muted);
		line-height: 1;
	}

	.frac strong {
		color: var(--ink);
	}

	.ring-text .pct {
		margin-top: 0.3rem;
		font-size: 1rem;
		font-weight: 650;
		color: var(--good);
	}

	.score {
		font-size: 1.2rem;
		font-weight: 600;
	}

	.sub {
		margin-top: 0.3rem;
		color: var(--muted);
	}

	.results h3 {
		margin: 1.75rem 0 0.75rem;
		font-size: 1rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}

	.missed {
		list-style: none;
		text-align: left;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.missed li {
		background: var(--bg);
		border-radius: 12px;
		padding: 0.85rem 1rem;
	}

	.mq {
		font-weight: 600;
		margin-bottom: 0.25rem;
	}

	.ma {
		color: var(--good);
	}

	.ma::before {
		content: '✓ ';
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem;
		justify-content: center;
		margin-top: 1.75rem;
	}
</style>
