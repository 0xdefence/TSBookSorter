import { Book } from "./types";

function getBeginnerBooks(books: Book[]): Book[] {
	return books.filter((book) => book.difficulty === 'beginner')
}