// entry point for all modules and my project 
import { bookShelf } from "./bookShelf";
import { getBeginnerBooks, isRead, getPythonBooks, getLLMBooks, totalBookCount, totalBooksbyExpert, calculateReadingProgress } from "./bookQuery";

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
console.log(isRead(bookShelf[0])) 

console.log(totalBookCount(bookShelf))

console.log(totalBooksbyExpert(bookShelf))

// progress ratio's
const progressRatio = calculateReadingProgress(bookShelf[1]) 
    if (progressRatio > 1) {
    console.log(`${progressRatio}%`);
        } else {
            console.log("Get reading!")
        };