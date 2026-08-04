import { Note, userID, bookID } from "../types/types"; 

export function getNotesbyUser(notes: Note[], searchUserID: userID): Note[] {
    return notes.filter((note) => note.userID === searchUserID)
}

export function getNoteTextbyUser(notes: Note[], searchUserID: userID): string[] {
    return notes
        .filter((note) => note.userID === searchUserID)
        .map((note) => note.noteText)
}

// we want to get notes by NoteID
export function getNotebyBookID(notes: Note[], searchBookID: bookID): Note[] {
    return notes.filter((note) => note.bookID === searchBookID)
}