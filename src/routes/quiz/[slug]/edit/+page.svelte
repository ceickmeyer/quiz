<script lang="ts">
	import QuizForm from '$lib/QuizForm.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Edit Quiz</title>
</svelte:head>

<QuizForm
	heading="Edit Quiz"
	submitLabel="Save changes"
	initial={data.markdown}
	error={form?.error}
	draftKey="quiz-draft-{data.slug}"
/>
