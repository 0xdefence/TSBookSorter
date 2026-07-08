// entry point for all modules and my project 
import { bookShelf } from "./bookShelf";
import { getBeginnerBooks } from "./bookQuery";

console.log(getBeginnerBooks(bookShelf));