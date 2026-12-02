import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { parseQuiz, generateSlug } from '$lib/parser';
import { supabase, TABLE } from '$lib/server/quizzes';

export const actions: Actions = {
	default: async ({ request }) => {
		const markdown = ((await request.formData()).get('markdown') as string) ?? '';
		if (!markdown.trim()) return fail(400, { error: 'Please paste your quiz markdown.' });

		let quiz;
		try {
			quiz = parseQuiz(markdown);
		} catch (e) {
			return fail(400, { error: e instanceof Error ? e.message : 'Failed to parse markdown.' });
		}

		const slug = generateSlug(quiz.title);
		const { error } = await supabase
			.from(TABLE)
			.insert({ slug, title: quiz.title, markdown, data: quiz });
		if (error) return fail(500, { error: `Failed to save quiz: ${error.message}` });

		redirect(303, '/');
	}
};
