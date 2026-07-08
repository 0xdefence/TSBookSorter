// entry point for all modules and my project 
import { bookShelf } from "./bookShelf";
import { getBeginnerBooks, isRead } from "./bookQuery";
import { getPythonBooks } from "./bookQuery";
import { getLLMBooks } from "./bookQuery";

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