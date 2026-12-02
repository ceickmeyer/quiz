<script lang="ts">
	import { enhance } from '$app/forms';

	let { data } = $props();
	const quizzes = $derived(data.quizzes);
</script>

<svelte:head>
	<title>Quizzes</title>
</svelte:head>

<div class="page">
	<header class="page-header">
		<h1>Quizzes</h1>
		<a href="/create" class="btn btn-primary">+ New Quiz</a>
	</header>

	{#if data.dbError}
		<p class="notice">Couldn't load quizzes: {data.dbError}</p>
	{/if}

	{#if quizzes.length === 0}
		<div class="empty">
			<p>No quizzes yet.</p>
			<a href="/create" class="btn btn-primary">Make your first quiz</a>
		</div>
	{:else}
		<ul class="grid">
			{#each quizzes as quiz (quiz.slug)}
				<li class="tile">
					<a class="play" href="/quiz/{quiz.slug}">
						<span class="title">{quiz.title}</span>
						<span class="meta">
							{quiz.count} question{quiz.count === 1 ? '' : 's'} ·
							{new Date(quiz.created_at).toLocaleDateString('en-US', {
								month: 'short',
								day: 'numeric',
								year: 'numeric'
							})}
						</span>
						<span class="start">Start ›</span>
					</a>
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

	.play {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 1.25rem 1.25rem 1rem;
		text-decoration: none;
		min-height: 140px;
		transition: background 0.15s;
	}

	.play:active {
		background: var(--accent-soft);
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

	.start {
		margin-top: auto;
		padding-top: 0.75rem;
		color: var(--accent);
		font-weight: 650;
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
