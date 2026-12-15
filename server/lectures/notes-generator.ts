import Groq from 'groq-sdk';
import { Lecture } from '../../src/types/lectures';
import { setLectureNotes } from './lecture-store';
import { updateLectureStatus, updateLectureError } from './lecture-store';

const MAX_TOKENS = 4000; // Respect OpenRouter free tier limit

export interface NotesGenerationResult {
  success: boolean;
  notes?: string;
  keyTerms?: string[];
  mcqQuiz?: Lecture['mcqQuiz'];
  error?: string;
}

/**
 * Generate notes from transcript using configured text model
 */
export async function generateNotesFromTranscript(
  groqClient: Groq,
  lectureId: string,
  transcript: string
): Promise<NotesGenerationResult> {
  if (!transcript || transcript.trim().length === 0) {
    return {
      success: false,
      error: 'Empty transcript',
    };
  }

  try {
    updateLectureStatus(lectureId, 'generating', 70);

    // Truncate transcript if too long to fit in context
    const truncatedTranscript = transcript.substring(0, 10000);

    // Generate comprehensive notes with structured format
    const notesPrompt = `You are an expert note-taking assistant. Based on the following lecture transcript, create:

1. Comprehensive lecture notes (key concepts, explanations)
2. A list of key terms and definitions
3. 5 multiple-choice questions with answers

Format your response as JSON with this structure:
{
  "notes": "Detailed markdown notes...",
  "keyTerms": ["term1: definition1", "term2: definition2", ...],
  "questions": [
    {
      "question": "Question text?",
      "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
      "correctAnswer": "A",
      "explanation": "Why this is correct..."
    },
    ...
  ]
}

Lecture Transcript:
${truncatedTranscript}`;

    const response = await groqClient.chat.completions.create({
      model: 'mixtral-8x7b-32768', // Fast Groq model
      messages: [
        {
          role: 'user',
          content: notesPrompt,
        },
      ],
      max_tokens: MAX_TOKENS,
      temperature: 0.7,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return {
        success: false,
        error: 'No response from model',
      };
    }

    // Parse JSON response
    let parsed: any;
    try {
      // Extract JSON from response (may contain markdown code blocks)
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }
      parsed = JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('Failed to parse model response:', e);
      return {
        success: false,
        error: `Failed to parse model response: ${(e as Error).message}`,
      };
    }

    // Validate structure
    if (!parsed.notes || !Array.isArray(parsed.keyTerms) || !Array.isArray(parsed.questions)) {
      return {
        success: false,
        error: 'Invalid response structure from model',
      };
    }

    // Build MCQ quiz with IDs
    const mcqQuiz: Lecture['mcqQuiz'] = {
      questions: parsed.questions.map((q: any, idx: number) => ({
        id: `q${idx + 1}`,
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      })),
    };

    // Save to store
    setLectureNotes(lectureId, parsed.notes, parsed.keyTerms, mcqQuiz);

    return {
      success: true,
      notes: parsed.notes,
      keyTerms: parsed.keyTerms,
      mcqQuiz,
    };
  } catch (error) {
    const errorMsg = `Notes generation failed: ${(error as Error).message}`;
    console.error(errorMsg);
    updateLectureError(lectureId, errorMsg);

    return {
      success: false,
      error: errorMsg,
    };
  }
}
