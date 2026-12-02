<script lang="ts">
	import Player from '$lib/Player.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>{data.quiz.title}</title>
</svelte:head>

{#key data.ordered}
	<Player quiz={data.quiz} ordered={data.ordered} />
{/key}
