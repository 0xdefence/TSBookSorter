export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'; 
export type userID = string;
export type bookID = string; 
export type pagesRead = number;
export type pageCount = number;
export type Subject = string;

export interface Book {
	bookID: bookID;
	bookTitle: string;
	authorName: string[];
	subject: Subject[];
	pageCount: number;
	summary: string;
	difficulty: Difficulty;
	pagesRead: pagesRead;
}

export interface CurrentBook {
	currentBookTitle: string;
	currentBookPagesRead: pagesRead;
	currentBookPageCount: pageCount;
	percentComplete: number;
};

// string for UUIDs 
// skillLevel logic: user will have access to books depending on their skillLevel
// TODO: create a function to retrieve books for the user depending on difficulty level! 
// isLoggedIn: fact RE session, not about user! 
export interface User {
	name: string;
	userId: userID;
	currentBook: CurrentBook;
	email: string;
	username: string;
	skillLevel: Difficulty;
}

// notePad for users 
export interface Note {
	userID: userID;
	bookID: bookID;
	noteText: string;
	datestamp: string; 
}

export interface userLogs {
    userID: userID;
    bookID: bookID; // current book on
    pagesRead: pagesRead; // pagesRead
}