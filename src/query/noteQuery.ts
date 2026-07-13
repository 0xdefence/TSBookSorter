import { Note, userID } from "../types/types";

export function getNotesbyUser(notes: Note[], searchUserID: userID): Note[] {
    return notes.filter((note) => note.userID === searchUserID)
}