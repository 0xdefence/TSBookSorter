// entry point for all modules and my project 
import { bookShelf } from "./data/bookShelf";
import { getBooksDifficulty, isRead, getBooksSubject, getLLMBooks, totalBookCount, totalBooksbyExpert, calculateReadingProgress } from "./query/bookQuery";
import { notePad } from "./data/notePad";
import { getNotesbyUser, getNoteTextbyUser } from "./query/notePadQuery";
import { getUsersReadingBooks } from "./query/userQuery";
import { userLogData } from "./data/userLogs";
import { userBase } from "./data/userBase";

// map function filters it out
console.log(getBooksDifficulty(bookShelf, 'expert').length)
console.log(getBooksSubject(bookShelf, 'Python').length)

console.log(getNoteTextbyUser(notePad, "719e3e96-d9a6-4c1d-8618-2d62fb03348b"))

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

// get notes by user
console.log(getNotesbyUser(notePad, "719e3e96-d9a6-4c1d-8618-2d62fb03348b"))  // Grand

console.log(getUsersReadingBooks([userBase[0]!], userLogData, bookShelf[0]!))
