<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import {
		CARD_SIDES,
		COUNT_PRESETS,
		DEFAULT_OPTIONS,
		RETRY_PRESETS,
		isDraw,
		optionsQuery,
		readOptions,
		type CardSide,
		type PlayOptions,
		type RetryPreset
	} from '$lib/options';
	import { countLabel } from '$lib/parser';

	const nounFor = (q: { count: number; cards: number }) =>
		q.cards === q.count ? 'cards' : q.cards ? 'items' : 'questions';

	let { data } = $props();
	const quizzes = $derived(data.quizzes);

	// Per-quiz play options, remembered on this device.
	let opts = $state<Record<string, PlayOptions>>({});
	let openSlug = $state<string | null>(null);
	let copied = $state<string | null>(null);

	onMount(() => {
		for (const q of data.quizzes) {
			const saved = localStorage.getItem(`quiz-opts:${q.slug}`);
			if (saved) opts[q.slug] = readOptions(new URLSearchParams(saved));
		}
	});

	const get = (slug: string) => opts[slug] ?? DEFAULT_OPTIONS;
	const href = (slug: string) => `/quiz/${slug}${optionsQuery(get(slug))}`;

	function set(slug: string, patch: Partial<PlayOptions>) {
		opts[slug] = { ...get(slug), ...patch };
		localStorage.setItem(`quiz-opts:${slug}`, optionsQuery(opts[slug]));
	}

	async function copyLink(slug: string) {
		const url = location.origin + href(slug);
		try {
			await navigator.clipboard.writeText(url);
			copied = slug;
			setTimeout(() => copied === slug && (copied = null), 1600);
		} catch {
			prompt('Copy this link:', url);
		}
	}

	const presets = Object.entries(RETRY_PRESETS) as [
		RetryPreset,
		(typeof RETRY_PRESETS)[RetryPreset]
	][];
	const sides = Object.entries(CARD_SIDES) as [CardSide, (typeof CARD_SIDES)[CardSide]][];
</script>

<svelte:head>
	<title>Quizzes</title>
</svelte:head>

<div class="page">
	<header class="page-header">
		<h1>Quizzes</h1>
		<a href="/create" class="btn btn-primary">+ New</a>
	</header>

	{#if data.dbError}
		<p class="notice">Couldn't load quizzes: {data.dbError}</p>
	{/if}

	{#if quizzes.length === 0}
		<div class="empty">
			<p>No quizzes yet.</p>
			<a href="/create" class="btn btn-primary">Make your first quiz or deck</a>
		</div>
	{:else}
		<ul class="grid">
			{#each quizzes as quiz (quiz.slug)}
				{@const o = get(quiz.slug)}
				{@const draw = isDraw(o, quiz.count)}
				<li class="tile">
					<div class="info">
						<span class="title">{quiz.title}</span>
						<span class="meta">
							{countLabel(quiz.count, quiz.cards)} ·
							{new Date(quiz.created_at).toLocaleDateString('en-US', {
								month: 'short',
								day: 'numeric',
								year: 'numeric'
							})}
						</span>
						<span class="meta">
							{draw ? `${o.count} random` : o.ordered ? 'In order' : 'Shuffled'}{quiz.cards &&
							o.side !== 'front'
								? ` · ${o.side === 'back' ? 'Back first' : 'Mixed sides'}`
								: ''} · {RETRY_PRESETS[o.retry].label} retries
						</span>
					</div>
					<div class="modes">
						<a class="btn btn-primary" href={href(quiz.slug)}>Start</a>
						<button
							class="btn btn-ghost settings-btn"
							class:on={openSlug === quiz.slug}
							aria-expanded={openSlug === quiz.slug}
							aria-label="Options for {quiz.title}"
							onclick={() => (openSlug = openSlug === quiz.slug ? null : quiz.slug)}
						>
							Options
						</button>
					</div>
					{#if openSlug === quiz.slug}
						<div class="options">
							<span class="label">Length</span>
							<div class="seg-group wrap">
								<button class:sel={!draw} onclick={() => set(quiz.slug, { count: 0 })}>
									All {quiz.count}
								</button>
								{#each COUNT_PRESETS.filter((n) => n < quiz.count) as n (n)}
									<button class:sel={o.count === n} onclick={() => set(quiz.slug, { count: n })}>
										{n}
									</button>
								{/each}
								<input
									class="count-input"
									class:sel={draw && !COUNT_PRESETS.includes(o.count)}
									type="number"
									inputmode="numeric"
									min="1"
									max={quiz.count - 1}
									placeholder="Other"
									aria-label="Custom number of {nounFor(quiz)}"
									value={draw && !COUNT_PRESETS.includes(o.count) ? o.count : ''}
									onchange={(e) => {
										const n = Math.floor(Number(e.currentTarget.value));
										set(quiz.slug, { count: n > 0 && n < quiz.count ? n : 0 });
									}}
								/>
							</div>
							{#if draw}
								<span class="hint">{o.count} random {nounFor(quiz)}, different each time</span>
							{/if}

							<span class="label">Order</span>
							<div class="seg-group" class:locked={draw}>
								<button
									class:sel={draw || !o.ordered}
									disabled={draw}
									onclick={() => set(quiz.slug, { ordered: false })}
								>
									Shuffled
								</button>
								<button
									class:sel={!draw && o.ordered}
									disabled={draw}
									onclick={() => set(quiz.slug, { ordered: true })}
								>
									In order
								</button>
							</div>

							{#if quiz.cards}
								<span class="label">Cards: show first</span>
								<div class="seg-group">
									{#each sides as [key, sd] (key)}
										<button
											class:sel={o.side === key}
											onclick={() => set(quiz.slug, { side: key })}
										>
											{sd.label}
										</button>
									{/each}
								</div>
								<span class="hint">{CARD_SIDES[o.side].hint}</span>
							{/if}

							<span class="label">Missed {nounFor(quiz)}</span>
							<div class="seg-group wrap">
								{#each presets as [key, p] (key)}
									<button
										class:sel={o.retry === key}
										onclick={() => set(quiz.slug, { retry: key })}
									>
										{p.label}
									</button>
								{/each}
							</div>
							<span class="hint">{RETRY_PRESETS[o.retry].hint}</span>

							<button class="btn btn-ghost copy" onclick={() => copyLink(quiz.slug)}>
								{copied === quiz.slug ? 'Link copied ✓' : 'Copy link'}
							</button>
						</div>
					{/if}
					<div class="tools">
						<a class="tool" href="/quiz/{quiz.slug}/edit">Edit</a>
						<form
							method="POST"
							action="?/delete"
							use:enhance={() =>
								async ({ update }) =>
									update({ reset: false })}
						>
							<input type="hidden" name="slug" value={quiz.slug} />
							<button
								type="submit"
								class="tool danger"
								onclick={(e) => {
									if (!confirm(`Delete "${quiz.title}"?`)) e.preventDefault();
								}}
							>
								Delete
							</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.notice {
		background: var(--bad-soft);
		color: var(--bad);
		padding: 0.8rem 1rem;
		border-radius: 12px;
		margin-bottom: 1rem;
	}

	.empty {
		text-align: center;
		color: var(--muted);
		margin-top: 5rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.25rem;
		font-size: 1.15rem;
	}

	.grid {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 1rem;
	}

	.tile {
		background: var(--card);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 1.25rem 1.25rem 1rem;
	}

	.modes {
		display: flex;
		gap: 0.6rem;
		padding: 0 1.25rem 1.25rem;
	}

	.modes .btn {
		flex: 1;
		padding: 0 0.75rem;
	}

	.settings-btn {
		flex: 0 0 auto !important;
	}

	.settings-btn.on {
		border-color: var(--accent);
		color: var(--accent);
	}

	.options {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0 1.25rem 1.25rem;
	}

	.label {
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		margin-top: 0.25rem;
	}

	.seg-group {
		display: flex;
		background: var(--bg);
		border-radius: 12px;
		padding: 3px;
		gap: 3px;
	}

	.seg-group.wrap {
		flex-wrap: wrap;
	}

	.seg-group button {
		flex: 1 1 auto;
		min-height: 40px;
		padding: 0 0.7rem;
		border-radius: 9px;
		font-size: 0.92rem;
		font-weight: 550;
		color: var(--muted);
		white-space: nowrap;
	}

	.seg-group button.sel {
		background: var(--card);
		color: var(--ink);
		box-shadow: 0 1px 3px rgb(30 30 50 / 0.12);
	}

	.seg-group.locked {
		opacity: 0.55;
	}

	.count-input {
		flex: 0 1 4.2rem;
		min-width: 3.5rem;
		min-height: 40px;
		border: none;
		border-radius: 9px;
		background: transparent;
		text-align: center;
		font: inherit;
		font-size: 0.92rem;
		font-weight: 550;
		color: var(--ink);
	}

	.count-input.sel {
		background: var(--card);
		box-shadow: 0 1px 3px rgb(30 30 50 / 0.12);
	}

	.hint {
		font-size: 0.88rem;
		color: var(--muted);
	}

	.copy {
		margin-top: 0.4rem;
		min-height: 44px;
		font-size: 0.98rem;
	}

	.title {
		font-size: 1.25rem;
		font-weight: 650;
		line-height: 1.25;
		letter-spacing: -0.01em;
	}

	.meta {
		color: var(--muted);
		font-size: 0.9rem;
	}

	.tools {
		display: flex;
		border-top: 1px solid var(--line);
	}

	.tools form {
		flex: 1;
		display: flex;
	}

	.tool {
		flex: 1;
		min-height: 48px;
		display: grid;
		place-items: center;
		color: var(--muted);
		font-size: 0.95rem;
		font-weight: 550;
		text-decoration: none;
	}

	.tool:active {
		background: rgb(0 0 0 / 0.04);
	}

	.tools > a {
		border-right: 1px solid var(--line);
	}

	.danger:active {
		color: var(--bad);
	}
</style>
