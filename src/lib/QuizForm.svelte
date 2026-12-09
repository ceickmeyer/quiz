<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { parseQuiz } from '$lib/parser';
	import aiInstructions from '../../claude-instructions.md?raw';

	let {
		heading,
		submitLabel,
		initial = '',
		error = null,
		draftKey
	}: {
		heading: string;
		submitLabel: string;
		initial?: string;
		error?: string | null;
		draftKey: string;
	} = $props();

	// svelte-ignore state_referenced_locally
	let markdown = $state(initial);

	onMount(() => {
		const draft = sessionStorage.getItem(draftKey);
		if (draft !== null) markdown = draft;
	});

	$effect(() => {
		if (markdown !== initial) sessionStorage.setItem(draftKey, markdown);
	});
	let submitting = $state(false);

	const parsed = $derived.by(() => {
		if (!markdown.trim()) return null;
		try {
			return { quiz: parseQuiz(markdown), error: null };
		} catch (e) {
			return { quiz: null, error: (e as Error).message };
		}
	});

	const example = `# Cell Biology

- What is the powerhouse of the cell? >>A)
    - Mitochondria
    - Nucleus
    - Ribosome
    - None of the above
- Which organelle makes proteins? >>A)
    - Ribosome
    - Golgi apparatus
    - Lysosome`;

	let copied = $state(false);
	async function copyInstructions() {
		try {
			await navigator.clipboard.writeText(aiInstructions);
			copied = true;
			setTimeout(() => (copied = false), 1600);
		} catch {
			prompt('Copy these instructions:', aiInstructions);
		}
	}

	function preview(ordered: boolean) {
		if (!parsed?.quiz) return;
		sessionStorage.setItem('quiz-preview', JSON.stringify(parsed.quiz));
		sessionStorage.setItem('quiz-preview-back', location.pathname);
		goto(ordered ? '/preview?order=1' : '/preview');
	}
</script>

<div class="page">
	<header class="page-header">
		<a class="back" href="/">‹ Quizzes</a>
		<h1>{heading}</h1>
	</header>

	<form
		method="POST"
		use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				await update({ reset: false });
				sessionStorage.removeItem(draftKey);
				submitting = false;
			};
		}}
	>
		<div class="help">
			<p>
				Paste a quiz in RemNote format: a question ending in <code>&gt;&gt;A)</code>, then its
				choices indented underneath. <strong>The first choice is the correct one</strong>; they get
				shuffled when you play. A <code># Heading</code> becomes the quiz title.
			</p>
			<div class="help-actions">
				{#if !markdown}
					<button type="button" class="link" onclick={() => (markdown = example)}>
						Fill in an example
					</button>
				{/if}
				<button type="button" class="link" onclick={copyInstructions}>
					{copied ? 'Copied ✓' : 'Copy AI instructions'}
				</button>
			</div>
		</div>

		<textarea
			name="markdown"
			bind:value={markdown}
			placeholder={example}
			rows="20"
			spellcheck="false"
			autocapitalize="off"
			autocomplete="off"
			required
		></textarea>

		<div class="status" aria-live="polite">
			{#if parsed?.quiz}
				<span class="ok">
					✓ “{parsed.quiz.title}” · {parsed.quiz.questions.length} question{parsed.quiz.questions
						.length === 1
						? ''
						: 's'}
				</span>
			{:else if parsed?.error}
				<span class="err">{parsed.error}</span>
			{/if}
			{#if error}
				<span class="err">{error}</span>
			{/if}
		</div>

		<div class="actions">
			<button
				type="button"
				class="btn btn-ghost"
				disabled={!parsed?.quiz}
				onclick={() => preview(false)}
			>
				Try shuffled
			</button>
			<button
				type="button"
				class="btn btn-ghost"
				disabled={!parsed?.quiz}
				onclick={() => preview(true)}
			>
				Try in order
			</button>
			<button type="submit" class="btn btn-primary" disabled={submitting || !parsed?.quiz}>
				{submitting ? 'Saving…' : submitLabel}
			</button>
		</div>
	</form>
</div>

<style>
	.help {
		color: var(--muted);
		line-height: 1.5;
		margin-bottom: 0.9rem;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.4rem;
	}

	.help-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
	}

	.link {
		color: var(--accent);
		font-weight: 600;
		min-height: 40px;
	}

	textarea {
		width: 100%;
		background: var(--card);
		border: 1.5px solid var(--line);
		border-radius: 14px;
		padding: 1rem;
		font-family: ui-monospace, 'SF Mono', Menlo, monospace;
		font-size: 0.95rem;
		line-height: 1.55;
		resize: vertical;
		outline: none;
		tab-size: 4;
	}

	textarea:focus {
		border-color: var(--accent);
	}

	.status {
		min-height: 1.6rem;
		margin: 0.6rem 0.2rem;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		white-space: pre-line;
	}

	.ok {
		color: var(--good);
		font-weight: 600;
	}

	.err {
		color: var(--bad);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		justify-content: flex-end;
	}

	.actions .btn {
		min-width: 140px;
	}
</style>
