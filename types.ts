export interface Book {
	bookTitle: string;
	authorName: string[];
	subject: string[];
	pageCount: number;
	summary: string;
	difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert';
	pagesRead: number;
}