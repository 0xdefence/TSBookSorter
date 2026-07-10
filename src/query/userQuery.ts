import { bookShelf } from "../data/bookShelf";
import { User } from "../types/types";
import { Book } from "../types/types";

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