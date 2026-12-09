import { fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { supabase, TABLE } from '$lib/server/quizzes';
import { countKinds } from '$lib/parser';

export const load: PageServerLoad = async () => {
	const { data, error } = await supabase
		.from(TABLE)
		.select('slug, title, data, created_at')
		.order('created_at', { ascending: false });

	if (error) return { quizzes: [], dbError: error.message };

	return {
		quizzes: data.map((r) => ({
			slug: r.slug as string,
			title: r.title as string,
			count: (r.data?.questions?.length ?? 0) as number,
			cards: countKinds(r.data?.questions).cards,
			created_at: r.created_at as string
		})),
		dbError: null
	};
};

export const actions: Actions = {
	delete: async ({ request }) => {
		const slug = (await request.formData()).get('slug') as string;
		if (!slug) return fail(400, { error: 'Missing slug.' });
		const { error } = await supabase.from(TABLE).delete().eq('slug', slug);
		if (error) return fail(500, { error: 'Failed to delete quiz.' });
	}
};
