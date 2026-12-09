<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { countKinds, countLabel, parseQuiz } from '$lib/parser';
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

- Mitochondria >> Organelle that makes most of a cell's **ATP**
- Which organelle makes proteins? >>A)
    - Ribosome
    - Golgi apparatus
    - Lysosome
    - None of the above
- The phases of mitosis, in order >>>
    1. Prophase
    2. Metaphase
    3. Anaphase
    4. Telophase
- Mitosis vs. meiosis >>>
    | | Mitosis | Meiosis |
    |---|---|---|
    | Daughter cells | 2 | 4 |
    | Identical? | Yes | No |`;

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
				Paste a deck in RemNote format. Flashcards and multiple choice can be mixed in one deck. A <code
					># Heading</code
				> becomes the title.
			</p>
			<ul class="formats">
				<li>
					<strong>Flashcard:</strong> <code>Front &gt;&gt; Back</code>, or end the front with
					<code>&gt;&gt;&gt;</code> and indent a multi-line back underneath.
				</li>
				<li>
					<strong>Multiple choice:</strong> a question ending in <code>&gt;&gt;A)</code>, choices
					indented underneath. <strong>The first choice is the correct one</strong>; they get
					shuffled when you play.
				</li>
			</ul>
			<details class="cheats">
				<summary>Formatting</summary>
				<div class="cheat-grid">
					<code>**bold**</code><span><strong>bold</strong></span>
					<code>*italic*</code><span><em>italic</em></span>
					<code>__under__</code><span><u>under</u></span>
					<code>~~strike~~</code><span><s>strike</s></span>
					<code>==highlight==</code><span><mark>highlight</mark></span>
					<code>H~2~O, x^2^</code><span>H<sub>2</sub>O, x<sup>2</sup></span>
					<code>`code`</code><span><code>code</code></span>
					<code>$\frac{'{'}1{'}'}{'{'}2{'}'}$</code><span>LaTeX math</span>
					<code>[text](url)</code><span>link</span>
					<code>![alt](url)</code><span>image</span>
				</div>
				<p>
					In a multi-line flashcard (<code>&gt;&gt;&gt;</code>) the back can also have
					<code>- bullets</code>, <code>1. numbered</code> lists (indent to nest),
					<code>```code blocks```</code>, <code>$$display math$$</code>, <code>| tables |</code>,
					<code>&gt; quotes</code>, and <code>### headings</code>. A <code>---</code> line splits it:
					lines above are added to the front, lines below are the back.
				</p>
			</details>
			<div class="help-actions">
				{#if !markdown}
					<button type="button" class="link" onclick={() => (markdown = example)}>
						Fill in an example
					</button>
				{/if}
				<button type="button" class="link" onclick={copyInstructions}>
					{copied ? 'Copied ✓' : 'Copy AI instructions'}
				</button>
				<span class="hint">
					Paste them into a Claude project, then ask for flashcards, a quiz, or both mixed.
				</span>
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
					✓ “{parsed.quiz.title}” · {countLabel(
						parsed.quiz.questions.length,
						countKinds(parsed.quiz.questions).cards
					)}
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

	.formats {
		padding-left: 1.2rem;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.cheats summary {
		cursor: pointer;
		color: var(--accent);
		font-weight: 600;
		min-height: 36px;
		display: flex;
		align-items: center;
	}

	.cheats p {
		margin-top: 0.5rem;
	}

	.cheat-grid {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.3rem 1rem;
		align-items: baseline;
	}

	.hint {
		align-self: center;
		font-size: 0.9rem;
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
