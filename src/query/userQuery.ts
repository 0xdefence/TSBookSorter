import { bookShelf } from "../data/bookShelf";
import { userLogs } from "../types/types";
import { User } from "../types/types";
import { Book } from "../types/types";
import { bookID } from "../types/types";
import { CurrentBook } from "../types/types";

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
export function getUsersReadingBooks(users: User[], logs: userLogs[], getBookID: Book[]): User[] {
    const getUserLogs = logs.filter((log) => log.bookID === getBookID)
    const userIDs = getUserLogs.map((log) => log.userID)
        return users.filter((user) => userIDs.includes(user.userId))
}

// getReadingSummary(user, logs, books)
export function getReadingSummary(users: User[], logs: userLogs[], bookSummary: Book[]): Book[] { 

}

// getUserSkillLevels(users)