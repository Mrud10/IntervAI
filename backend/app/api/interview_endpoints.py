"""
RIPIS Interview Session Endpoints
New agentic interview flow:
  POST /api/interview/start   → generate syllabus + first question
  POST /api/interview/answer  → evaluate answer + return next question
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional, List
from openai import OpenAI
from app.core.config import settings
from app.core.auth import get_current_user
from app.core.database import User
import json

router = APIRouter()
client = OpenAI(
    api_key=settings.GROQ_API_KEY,
    base_url="https://api.groq.com/openai/v1",
)


# ── Request / Response Models ──────────────────────────────────────────────────

class StartSessionRequest(BaseModel):
    topic: str          # e.g. "DSA - Binary Trees" or free text like "React hooks"
    interview_type: str = "theory"   # "theory" | "coding"


class StartSessionResponse(BaseModel):
    session_id: str
    syllabus: List[str]
    first_question: str
    difficulty: str       # "easy" | "medium" | "hard"
    question_number: int


class AnswerRequest(BaseModel):
    session_id: str
    topic: str
    question: str
    answer: str
    difficulty: str
    expression: str       # "happy" | "neutral" | "worried"
    question_number: int
    interview_type: str = "theory"


class AnswerResponse(BaseModel):
    is_correct: bool
    score: int            # 0-10
    feedback: str
    ideal_answer: str
    next_question: Optional[str]
    next_difficulty: str
    hint: Optional[str]
    encouragement: str
    question_number: int
    session_complete: bool


# ── Helpers ────────────────────────────────────────────────────────────────────

def _chat(system: str, user: str) -> str:
    """Single OpenAI chat call, returns text."""
    resp = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        temperature=0.7,
        max_tokens=1000,
    )
    return resp.choices[0].message.content.strip()


def _parse_json(raw: str) -> dict:
    """Strip markdown fences and parse JSON safely."""
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    return json.loads(cleaned)


# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.post("/interview/start", response_model=StartSessionResponse)
async def start_interview_session(
    request: StartSessionRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Given a topic, generate:
    - A concise syllabus (5-7 subtopics)
    - The first medium-difficulty interview question
    """
    system = """You are an expert technical interviewer. Given a topic, return ONLY valid JSON:
{
  "syllabus": ["subtopic1", "subtopic2", "subtopic3", "subtopic4", "subtopic5"],
  "first_question": "A clear, medium-difficulty interview question on this topic",
  "difficulty": "medium"
}
No markdown, no explanation, only the JSON object."""

    raw = _chat(system, f"Topic: {request.topic}\nInterview type: {request.interview_type}")
    data = _parse_json(raw)

    import uuid
    return StartSessionResponse(
        session_id=str(uuid.uuid4()),
        syllabus=data["syllabus"],
        first_question=data["first_question"],
        difficulty=data.get("difficulty", "medium"),
        question_number=1,
    )


@router.post("/interview/answer", response_model=AnswerResponse)
async def evaluate_answer(
    request: AnswerRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Evaluate the candidate's answer and decide the next question.

    Adaptive difficulty rules:
      - happy  + correct  → harder question
      - worried + wrong   → easier question + hint
      - neutral / mixed   → same difficulty
    Session ends after 8 questions.
    """
    is_last = request.question_number >= 8

    system = f"""You are a strict but encouraging technical interviewer evaluating a candidate.
The candidate's facial expression is: {request.expression} (happy=confident, worried=stressed/unsure, neutral=calm).

Adaptive rules you MUST follow:
- If expression is "happy" AND answer is correct → next_difficulty = one level HARDER
- If expression is "worried" AND answer is wrong  → next_difficulty = one level EASIER, provide a hint
- Otherwise                                       → keep difficulty the same

Difficulty levels in order: easy → medium → hard
Current difficulty: {request.difficulty}

{"This is the FINAL question. Set next_question to null and session_complete to true." if is_last else "Generate a follow-up question that builds on this topic."}

Return ONLY valid JSON:
{{
  "is_correct": true or false,
  "score": 0-10,
  "feedback": "2-3 sentences of constructive feedback",
  "ideal_answer": "The ideal answer in 2-3 sentences",
  "next_question": "Next interview question string" or null,
  "next_difficulty": "easy" or "medium" or "hard",
  "hint": "A helpful hint if wrong" or null,
  "encouragement": "A single warm encouraging sentence based on expression and performance",
  "session_complete": false
}}
No markdown, only JSON."""

    user_msg = (
        f"Topic: {request.topic}\n"
        f"Question: {request.question}\n"
        f"Candidate Answer: {request.answer}\n"
        f"Interview type: {request.interview_type}"
    )

    raw = _chat(system, user_msg)
    data = _parse_json(raw)

    return AnswerResponse(
        is_correct=data.get("is_correct", False),
        score=data.get("score", 5),
        feedback=data.get("feedback", ""),
        ideal_answer=data.get("ideal_answer", ""),
        next_question=data.get("next_question"),
        next_difficulty=data.get("next_difficulty", request.difficulty),
        hint=data.get("hint"),
        encouragement=data.get("encouragement", "Keep going!"),
        question_number=request.question_number + 1,
        session_complete=is_last or data.get("session_complete", False),
    )
