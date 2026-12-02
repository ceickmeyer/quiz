<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Player from '$lib/Player.svelte';
	import type { Quiz } from '$lib/parser';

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
	<Player {quiz} backHref={back} ordered={page.url.searchParams.get('order') === '1'} />
{:else}
	<div class="page"><a class="back" href="/create">‹ Nothing to preview</a></div>
{/if}
