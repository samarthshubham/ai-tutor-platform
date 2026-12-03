export interface Question {
  id: string;
  type: string;
  status: string;
  stem: string;
  difficulty: number;
  options: string[] | null;
  correctOption: number | null;
  rejectReason: string | null;
}

export interface QuestionGenerationJob {
  id: string;
}

export interface PracticeSession {
  id: string;
  items: {
    position: number;
    question: { id: string; type: string; topicId: string; stem: string };
  }[];
}
