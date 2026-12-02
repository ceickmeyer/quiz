<script lang="ts">
	import QuizForm from '$lib/QuizForm.svelte';

	let { form }: { form: { error?: string } | null } = $props();
</script>

<svelte:head>
	<title>New Quiz</title>
</svelte:head>

<QuizForm heading="New Quiz" submitLabel="Save quiz" error={form?.error} draftKey="quiz-draft-new" />
