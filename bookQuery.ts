import { Book } from "./types";

export function getBeginnerBooks(books: Book[]): Book[] {
	return books.filter((book) => book.difficulty === 'beginner')
}