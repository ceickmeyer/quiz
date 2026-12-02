<script lang="ts">
	import Player from '$lib/Player.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>{data.quiz.title}</title>
</svelte:head>

<Player quiz={data.quiz} />
