<script lang="ts">
	import Player from '$lib/Player.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>{data.quiz.title}</title>
</svelte:head>

{#key JSON.stringify(data.options)}
	<Player quiz={data.quiz} options={data.options} />
{/key}
