export type Engine = "simulated" | "claude";

/** Tiptap / ProseMirror JSON. This is the canonical stored form of a note body. */
export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

interface Row {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type NoteSource = "manual" | "text" | "pdf" | "voice" | "meeting" | "ai";

export interface Note extends Row {
  title: string;
  content: DocNode;
  /** Plain text projection of `content`, kept in step on every write. */
  text: string;
  collectionId: string | null;
  tags: string[];
  favorite: boolean;
  source: NoteSource;
  archivedAt: string | null;
  deletedAt: string | null;
  lastOpenedAt: string | null;
}

export interface Collection extends Row {
  name: string;
  description: string;
}

export interface Concept {
  name: string;
  description: string;
}

/** The latest AI analysis of a note. `id` is the note id: there is one per note. */
export interface NoteAnalysis extends Row {
  noteId: string;
  contentHash: string;
  summary: string;
  concepts: Concept[];
  suggestedTags: string[];
  openQuestions: string[];
  engine: Engine;
}

export type Relationship = "shared_concept" | "semantic_similarity" | "supports" | "contrasts" | "extends" | "related";
export type ConnectionStatus = "suggested" | "accepted" | "dismissed";

export interface Connection extends Row {
  sourceNoteId: string;
  targetNoteId: string;
  relationship: Relationship;
  explanation: string;
  sharedConcepts: string[];
  sourceQuote: string | null;
  targetQuote: string | null;
  strength: number;
  status: ConnectionStatus;
  origin: "ai" | "manual";
  engine: Engine | null;
  runId: string | null;
}

export type TaskStatus = "suggested" | "todo" | "in_progress" | "done" | "dismissed";
export type Priority = "low" | "medium" | "high";

export interface Task extends Row {
  title: string;
  status: TaskStatus;
  priority: Priority;
  /** Calendar date, YYYY-MM-DD. */
  dueDate: string | null;
  assignee: string | null;
  sourceNoteId: string | null;
  evidence: string | null;
  origin: "ai" | "manual";
  completedAt: string | null;
}

export interface Insight extends Row {
  text: string;
  noteIds: string[];
  concept: string | null;
  engine: Engine;
  dismissed: boolean;
}

export interface StudySet extends Row {
  title: string;
  description: string;
  noteIds: string[];
  engine: Engine;
}

export interface Card extends Row {
  setId: string;
  kind: "flashcard" | "quiz";
  front: string;
  back: string;
  options: string[] | null;
  answerIndex: number | null;
  explanation: string;
  sourceNoteId: string | null;
  sourceQuote: string | null;
  ease: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
}

export interface Review extends Row {
  cardId: string;
  setId: string;
  correct: boolean;
}

export interface ChatSession extends Row {
  title: string;
  mode: "workspace" | "note";
  noteId: string | null;
}

export interface SourceRef {
  n: number;
  noteId: string;
  noteTitle: string;
  heading: string | null;
  page: number | null;
  quote: string;
}

export interface ChatMessage extends Row {
  sessionId: string;
  role: "user" | "assistant";
  text: string;
  sources: SourceRef[];
  engine: Engine | null;
  error: string | null;
}

export interface Attachment extends Row {
  noteId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
}

export interface WorkspaceData {
  notes: Record<string, Note>;
  collections: Record<string, Collection>;
  analyses: Record<string, NoteAnalysis>;
  connections: Record<string, Connection>;
  insights: Record<string, Insight>;
  tasks: Record<string, Task>;
  studySets: Record<string, StudySet>;
  cards: Record<string, Card>;
  reviews: Record<string, Review>;
  chatSessions: Record<string, ChatSession>;
  chatMessages: Record<string, ChatMessage>;
  attachments: Record<string, Attachment>;
}

export type TableName = keyof WorkspaceData;

export interface WorkspaceMeta {
  id: string;
  name: string;
  kind: "demo" | "local" | "cloud";
}

/** A retrievable passage of a note. */
export interface Chunk {
  id: string;
  noteId: string;
  noteTitle: string;
  index: number;
  heading: string | null;
  page: number | null;
  text: string;
}

export interface ServerStatus {
  ai: boolean;
  model: string | null;
  transcription: boolean;
  embeddings: boolean;
  supabase: boolean;
  signedIn: boolean;
  email: string | null;
}
