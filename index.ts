// entry point for all modules and my project 
import { bookShelf } from "./bookShelf";
import { getBeginnerBooks } from "./bookQuery";
import { getPythonBooks } from "./bookQuery";

// map function filters it out
console.log(getBeginnerBooks(bookShelf).map((book) => book.bookTitle));

console.log(getPythonBooks(bookShelf).map((book) => book.bookTitle));