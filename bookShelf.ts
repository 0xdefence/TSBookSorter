import { Book } from "./types";

// List of all Books in the bookShelf
export const bookShelf: Book[] = [ {
		bookTitle: 'Clean Code in Python',
		authorName: ['Mariano Anaya'],
		subject: ['Python'],
		pageCount: 422,
		summary: 'Write professional, scalable, and maintainable Python code by applying industry-approved clean coding principles. Learn to refactor, implement SOLID principles, and structure code efficiently using the latest features in Python 3.9',
		difficulty: 'beginner',
		pagesRead: 0,
	},
	
	{
		bookTitle: 'Python Object-Oriented Programming',
		authorName: ['Steven F. Lott' , 'Dusty Phillips'],
		subject: ['Python' , 'OOP' , 'Object-Orientated Programming'],
		pageCount: 542,
		summary: 'This hands-on guide empowers Python developers to write clean, production-ready code using real-world OOP, design patterns, and concurrency tools.',
		difficulty: 'intermediate',
		pagesRead: 2,
	},
];
