import { Book, Difficulty, Subject} from "../types/types"
import { userLogs } from "../types/types";

// for singular types
export function getBooksDifficulty(books: Book[], difficultyLevel: Difficulty): Book[] {
	return books.filter((book) => book.difficulty === difficultyLevel)
}

// for array types
export function getBooksSubject(books: Book[], bookSubject: Subject): Book[] {
	return books.filter((book) => book.subject.includes(bookSubject))
}

// double return broken up by || 
export function getLLMBooks(books: Book[]): Book[] {
	return books.filter((book) => book.subject.includes('LLMs') || 
	book.subject.includes('LLMOps'))
}

export function isRead(book: Book): boolean {
	return book.pagesRead === book.pageCount
}

// total books
export function totalBookCount(books: Book[]): number {
	let total = 0;
		for (const book of books) {
			total = total + 1;
		}
		return total;
	}

// totalBooksbyExpert function, total and .filter
export function totalBooksbyExpert(books: Book[]): number {
	return books.filter((book) => book.difficulty === 'expert').length
}

// progress ratio: when we query a title, we can see the % of whether it has been read or not
export function calculateReadingProgress(book: Book): number {
	let progressRatio = book.pagesRead / book.pageCount;
		return progressRatio * 100;
}

// getMostReadBook
// TODO: tally pagesRead per bookID across userLogs, return the title with the highest total.
// export function getMostReadBook(books: Book[], logs: userLogs[]): string {
// 	const tally = ...
// }