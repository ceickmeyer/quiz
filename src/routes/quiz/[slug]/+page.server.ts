import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getQuiz } from '$lib/server/quizzes';
import { readOptions } from '$lib/options';

export const load: PageServerLoad = async ({ params, url }) => {
	const row = await getQuiz(params.slug);
	if (!row) error(404, 'Quiz not found');
	return { quiz: row.data, options: readOptions(url.searchParams) };
};
