import { Book } from "./types";

export function getBeginnerBooks(books: Book[]): Book[] {
	return books.filter((book) => book.difficulty === 'beginner')
}

export function getPythonBooks(books: Book[]): Book[] {
	return books.filter((book) => book.subject.includes('Python'))
}

export function getLLMBooks(books: Book[]): Book[] {
	return books.filter((book) => book.subject.includes('LLM'))
}