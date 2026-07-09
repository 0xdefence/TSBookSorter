type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'; 

export interface Book {
	bookTitle: string;
	authorName: string[];
	subject: string[];
	pageCount: number;
	summary: string;
	difficulty: Difficulty;
	pagesRead: number;
}

// string for UUIDs 
// skillLevel logic: user will have access to books depending on their skillLevel
// TODO: create a function to retrieve books for the user depending on difficulty level! 
// isLoggedIn: fact RE session, not about user! 
export interface User {
	name: string;
	id: string;
	email: string;
	username: string;
	skillLevel: Difficulty;
}