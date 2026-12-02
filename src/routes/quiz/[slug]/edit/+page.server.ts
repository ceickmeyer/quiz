import { error, fail, redirect } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { parseQuiz } from '$lib/parser';
import { getQuiz, supabase, TABLE } from '$lib/server/quizzes';

export const load: PageServerLoad = async ({ params }) => {
	const row = await getQuiz(params.slug);
	if (!row) error(404, 'Quiz not found');
	return { slug: row.slug, markdown: row.markdown };
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const markdown = ((await request.formData()).get('markdown') as string) ?? '';
		let quiz;
		try {
			quiz = parseQuiz(markdown);
		} catch (e) {
			return fail(400, { error: e instanceof Error ? e.message : 'Failed to parse markdown.' });
		}
		const { error: err } = await supabase
			.from(TABLE)
			.update({ title: quiz.title, markdown, data: quiz })
			.eq('slug', params.slug);
		if (err) return fail(500, { error: `Failed to save quiz: ${err.message}` });
		redirect(303, '/');
	}
};
