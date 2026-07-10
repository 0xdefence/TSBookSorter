export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'; 
export type userID = string;
export type bookID = string; 

export interface Book {
	bookTitle: string;
	authorName: string[];
	bookID: bookID;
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
	userId: userID;
	email: string;
	username: string;
	skillLevel: Difficulty;
}