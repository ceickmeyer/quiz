<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Player from '$lib/Player.svelte';
	import type { Quiz } from '$lib/parser';
	import { readOptions } from '$lib/options';

	let quiz = $state<Quiz | null>(null);
	let back = $state('/create');

	onMount(() => {
		const raw = sessionStorage.getItem('quiz-preview');
		if (raw) quiz = JSON.parse(raw);
		back = sessionStorage.getItem('quiz-preview-back') ?? '/create';
	});
</script>

<svelte:head>
	<title>Preview</title>
</svelte:head>

{#if quiz}
	<Player {quiz} backHref={back} options={readOptions(page.url.searchParams)} />
{:else}
	<div class="page"><a class="back" href="/create">‹ Nothing to preview</a></div>
{/if}
