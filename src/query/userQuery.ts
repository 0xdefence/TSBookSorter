import { bookShelf } from "../data/bookShelf";
import { userLogs } from "../types/types";
import { User } from "../types/types";
import { Book } from "../types/types";
import { ReadingSummary } from "../types/types";

// shows all beginner users, can be replicated across diff difficulties
export function showBeginnerUsers(user: User[]): User[] {
    return user.filter((user) => user.skillLevel === 'beginner')
}

export function showBeginnerBooks(user: User): Book[] {
	if (user.skillLevel === 'beginner') {
		return bookShelf.filter((book) => book.difficulty === 'beginner')
    } else {
        return []
    } 
}

// getUserReadingBooks(users, logs, books)
export function getUsersReadingBooks(users: User[], logs: userLogs[], getBookID: Book): User[] {
    const getUserLogs = logs.filter((log) => log.bookID === getBookID.bookID)
    const userIDs = getUserLogs.map((log) => log.userID)
        return users.filter((user) => userIDs.includes(user.userID))
}

// get the current book
export function getReadingSummary(users: User, logs: userLogs[], books: Book[]): ReadingSummary | undefined {
    const currentLogs = logs.find((log) => log.userID === users.userID)
    if (!currentLogs) return undefined;

    const currentBook = books.find((book) => book.bookID === currentLogs?.bookID)
    if (!currentBook) return undefined;

    return {
        currentBookTitle: currentBook.bookTitle,
	    currentBookPagesRead: currentLogs.pagesRead,
	    currentBookPageCount: currentBook.pageCount,
	    percentComplete: (currentLogs.pagesRead / currentBook?.pageCount) * 100,
    }
}

