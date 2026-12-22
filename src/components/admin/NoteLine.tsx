import type { Note } from "./syncNote";

export function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return (
    <p role={note.bad ? "alert" : "status"} className={`font-pixel text-base break-words [overflow-wrap:anywhere] ${note.bad ? "text-berry" : "text-lagoon"}`}>
      {note.text}
    </p>
  );
}
