// entry point for all modules and my project 
import { bookShelf } from "./data/bookShelf";
import { userBase } from "./data/userBase";
import { getBeginnerBooks, isRead, getPythonBooks, getLLMBooks, totalBookCount, totalBooksbyExpert, calculateReadingProgress } from "./query/bookQuery";
import { showBeginnerBooks, showBeginnerUsers } from "./query/userQuery";
import { Difficulty } from "./types/types";

// map function filters it out
console.log(getBeginnerBooks(bookShelf).map((book) => book.bookTitle));

console.log(getPythonBooks(bookShelf).map((book) => book.bookTitle));

// if/else function
const result = getLLMBooks(bookShelf) 
    if (result.length > 0) {
    console.log(result);
        } else {
            console.log("Sorry, no LLM Books")
        };

// isRead, totalBooks and totalBooksbyExpert
// TODO: replace ! with proper narrowing (use if check)
console.log(isRead(bookShelf[0]!)) 

console.log(totalBookCount(bookShelf))

console.log(totalBooksbyExpert(bookShelf))

// progress ratio's
const progressRatio = calculateReadingProgress(bookShelf[1]!) 
    if (progressRatio > 0) {
    console.log(`${progressRatio.toFixed(2)}%, or ${bookShelf[1]!.pagesRead} out of ${bookShelf[1]!.pageCount} pages`);
        } else {
            console.log("Get reading!")
        };

// userbase test command
console.log(showBeginnerUsers(userBase))

const beginnerBooks = showBeginnerBooks(userBase[0])