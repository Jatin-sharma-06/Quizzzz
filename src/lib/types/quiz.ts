export type QuizStatus = "draft" | "published" | "archived";

export type QuizSummary = {
  id: string;
  title: string;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  status: QuizStatus;
  updated_at: string;
  questionCount: number;
};

export type QuestionOption = { id: string; option_text: string; option_order: number };

export type EditableQuestion = {
  id: string;
  question_text: string;
  question_order: number;
  points: number;
  time_limit_seconds: number;
  explanation: string | null;
  options: QuestionOption[];
  correctOptionId: string | null;
};

export type EditableQuiz = {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  instructions: string;
  visibility: "private" | "unlisted" | "public";
  status: QuizStatus;
  settings: unknown;
  questions: EditableQuestion[];
  hasSessions: boolean;
};

export type ActionResult<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string };
