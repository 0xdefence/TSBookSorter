import { userID, bookID, pagesRead } from "../types/types";

export interface userLogs {
    userID: userID;
    bookID: bookID; // current book on
    pagesRead: pagesRead; // pagesRead
}

// TODO: booksRead as a calculation
// progress to next level to also be done! (% or page no, or book
// diff left)