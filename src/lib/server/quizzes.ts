import { supabase } from './supabase';
import type { Quiz } from '$lib/parser';

export interface QuizRow {
	slug: string;
	title: string;
	markdown: string;
	data: Quiz;
	created_at: string;
}

export const TABLE = 'quizzes';

export async function getQuiz(slug: string) {
	const { data, error } = await supabase
		.from(TABLE)
		.select('slug, title, markdown, data, created_at')
		.eq('slug', slug)
		.single();
	if (error || !data) return null;
	return data as QuizRow;
}

export { supabase };
