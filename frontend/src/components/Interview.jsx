/**
 * Interview.jsx
 *
 * Full agentic mock interview page.
 * Flow:
 *   1. Topic input  → POST /api/interview/start  → syllabus + first question
 *   2. Avatar speaks the question (TTS, existing voice system)
 *   3. Camera detects expression in real-time
 *   4. User types/speaks answer → POST /api/interview/answer
 *   5. Adaptive: harder if happy+correct, easier+hint if worried+wrong
 *   6. Session ends after 8 questions → results screen
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import InterviewerAvatar from "./InterviewerAvatar";
import CameraPanel from "./CameraPanel";
import { useFaceExpression } from "../hooks/useFaceExpression";

// ── Difficulty badge helper ────────────────────────────────────────────────────
const DIFF_META = {
    easy:   { label: "EASY",   color: "#27AE60", bg: "#27AE6022" },
    medium: { label: "MEDIUM", color: "#F39C12", bg: "#F39C1222" },
    hard:   { label: "HARD",   color: "#E74C3C", bg: "#E74C3C22" },
};

function DiffBadge({ diff }) {
    const m = DIFF_META[diff] || DIFF_META.medium;
    return (
        <span style={{
            padding: "2px 10px", borderRadius: 20,
            fontSize: 10, fontWeight: "bold",
            color: m.color, background: m.bg,
            border: `1px solid ${m.color}55`,
            fontFamily: "monospace", letterSpacing: 1,
        }}>{m.label}</span>
    );
}

// ── Score ring ─────────────────────────────────────────────────────────────────
function ScoreRing({ score, max = 10 }) {
    const pct = score / max;
    const r = 28, circ = 2 * Math.PI * r;
    const color = pct >= 0.7 ? "#27AE60" : pct >= 0.4 ? "#F39C12" : "#E74C3C";
    return (
        <svg width="70" height="70" viewBox="0 0 70 70">
            <circle cx="35" cy="35" r={r} fill="none" stroke="#2a2a2a" strokeWidth="6" />
            <circle cx="35" cy="35" r={r} fill="none" stroke={color} strokeWidth="6"
                strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
                strokeLinecap="round" transform="rotate(-90 35 35)"
                style={{ transition: "stroke-dashoffset 0.8s ease" }} />
            <text x="35" y="40" textAnchor="middle" fill={color} fontSize="14" fontWeight="bold"
                fontFamily="monospace">{score}</text>
        </svg>
    );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function Interview() {
    const { token, user, logout } = useAuth();

    // Face detection
    const { expression: detectedExpr, videoRef, canvasRef, ready: camReady, error: camError }
        = useFaceExpression();
    const [expressionOverride, setExpressionOverride] = useState(null);
    const expression = expressionOverride || detectedExpr;

    // Session state
    const [phase, setPhase]           = useState("setup");   // setup | interview | result
    const [topicInput, setTopicInput] = useState("");
    const [sessionId, setSessionId]   = useState(null);
    const [syllabus, setSyllabus]     = useState([]);
    const [currentQ, setCurrentQ]     = useState(null);
    const [difficulty, setDifficulty] = useState("medium");
    const [questionNum, setQuestionNum] = useState(1);
    const [answer, setAnswer]         = useState("");
    const [loading, setLoading]       = useState(false);
    const [error, setError]           = useState("");

    // Avatar
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [avatarMood, setAvatarMood] = useState("neutral");
    const [avatarText, setAvatarText] = useState("");

    // Feedback panel
    const [feedback, setFeedback]     = useState(null);   // last AnswerResponse
    const [showFeedback, setShowFeedback] = useState(false);

    // Results
    const [sessionScores, setSessionScores] = useState([]); // [{q, score, correct}]

    // Voice
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const speechRef = useRef(null);

    // ── TTS ──────────────────────────────────────────────────────────────────
    const speak = useCallback((text, mood = "neutral") => {
        setAvatarText(text);
        setAvatarMood(mood);
        setIsSpeaking(true);

        if (voiceEnabled && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            u.rate = 0.92; u.pitch = 1.05;
            u.onend = () => setIsSpeaking(false);
            u.onerror = () => setIsSpeaking(false);
            window.speechSynthesis.speak(u);
        } else {
            // Show text for the reading time, then stop animation
            const duration = Math.max(2000, text.length * 55);
            clearTimeout(speechRef.current);
            speechRef.current = setTimeout(() => setIsSpeaking(false), duration);
        }
    }, [voiceEnabled]);

    // ── Start session ─────────────────────────────────────────────────────────
    const startSession = async () => {
        if (!topicInput.trim()) return;
        setLoading(true);
        setError("");

        try {
            const res = await fetch("/api/interview/start", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ topic: topicInput, interview_type: "theory" }),
            });
            if (!res.ok) throw new Error("Failed to start session");
            const data = await res.json();

            setSessionId(data.session_id);
            setSyllabus(data.syllabus);
            setCurrentQ(data.first_question);
            setDifficulty(data.difficulty);
            setQuestionNum(1);
            setPhase("interview");
            setSessionScores([]);
            setFeedback(null);
            setShowFeedback(false);

            speak(
                `Welcome! I'm Alex, your interviewer today. We'll cover ${topicInput}. ` +
                `Here is question one: ${data.first_question}`,
                "encouraging"
            );
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    // ── Submit answer ─────────────────────────────────────────────────────────
    const submitAnswer = async () => {
        if (!answer.trim()) return;
        setLoading(true);
        setShowFeedback(false);
        speak("Let me think about that...", "thinking");

        try {
            const res = await fetch("/api/interview/answer", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    session_id: sessionId,
                    topic: topicInput,
                    question: currentQ,
                    answer,
                    difficulty,
                    expression,
                    question_number: questionNum,
                    interview_type: "theory",
                }),
            });
            if (!res.ok) throw new Error("Evaluation failed");
            const data = await res.json();

            // Record score
            setSessionScores(prev => [...prev, {
                q: currentQ, score: data.score, correct: data.is_correct, diff: difficulty,
            }]);

            setFeedback(data);
            setShowFeedback(true);
            setAnswer("");

            if (data.session_complete) {
                speak(
                    `${data.encouragement} That concludes our interview! ` +
                    `Let me show you your results.`,
                    "encouraging"
                );
                setTimeout(() => setPhase("result"), 3500);
            } else {
                // Speak encouragement + next question
                const nextText = data.hint
                    ? `${data.encouragement} Here's a hint: ${data.hint}. ` +
                      `Next question: ${data.next_question}`
                    : `${data.encouragement} Next question: ${data.next_question}`;

                speak(nextText, data.is_correct ? "encouraging" : "serious");

                setTimeout(() => {
                    setCurrentQ(data.next_question);
                    setDifficulty(data.next_difficulty);
                    setQuestionNum(data.question_number);
                    setShowFeedback(false);
                }, 4000);
            }
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    // ── Restart ───────────────────────────────────────────────────────────────
    const restart = () => {
        setPhase("setup");
        setTopicInput("");
        setFeedback(null);
        setAnswer("");
        setAvatarMood("neutral");
        setIsSpeaking(false);
        window.speechSynthesis?.cancel();
    };

    // ── Render: Setup ─────────────────────────────────────────────────────────
    if (phase === "setup") {
        return (
            <div className="app-container">
                <header className="header">
                    <div className="logo">
                        <span className="logo-icon">&lt;/&gt;</span>
                        <h1>RIPIS</h1>
                    </div>
                    <p className="tagline">Mock Interview — AI Powered</p>
                </header>

                <main style={{ maxWidth: 700, margin: "0 auto", padding: "2rem 1rem" }}>
                    <div className="glass-card panel" style={{ textAlign: "center" }}>
                        <InterviewerAvatar isSpeaking={false} mood="encouraging" />

                        <h2 style={{ margin: "1.5rem 0 0.5rem", color: "var(--orange-primary)" }}>
                            Meet Alex, Your AI Interviewer
                        </h2>
                        <p style={{ color: "var(--text-secondary)", marginBottom: "2rem", fontSize: "0.9rem" }}>
                            Alex adapts question difficulty based on your answers and facial expressions.
                            Camera detects if you're confident or unsure — and responds accordingly.
                        </p>

                        <div style={{ textAlign: "left", marginBottom: "1.5rem" }}>
                            <label style={{ display: "block", marginBottom: 8, color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                                What topic do you want to be interviewed on?
                            </label>
                            <input
                                value={topicInput}
                                onChange={e => setTopicInput(e.target.value)}
                                onKeyDown={e => e.key === "Enter" && startSession()}
                                placeholder="e.g. Binary Trees, OS Deadlocks, SQL Joins, React Hooks..."
                                style={{
                                    width: "100%", padding: "12px 16px",
                                    borderRadius: 10, border: "1.5px solid var(--glass-border)",
                                    background: "var(--black-elevated)",
                                    color: "var(--text-primary)", fontSize: "1rem",
                                    fontFamily: "var(--font-mono, monospace)",
                                    outline: "none",
                                    transition: "border-color 0.2s",
                                }}
                                onFocus={e => e.target.style.borderColor = "var(--orange-primary)"}
                                onBlur={e => e.target.style.borderColor = "var(--glass-border)"}
                            />
                        </div>

                        {error && <p style={{ color: "var(--error)", marginBottom: "1rem", fontSize: "0.85rem" }}>{error}</p>}

                        <button
                            className="btn btn-primary btn-full"
                            onClick={startSession}
                            disabled={loading || !topicInput.trim()}
                        >
                            {loading ? "Preparing Interview..." : "Start Mock Interview →"}
                        </button>

                        {/* Feature pills */}
                        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: "1.5rem" }}>
                            {["📷 Face Expression AI", "🎯 Adaptive Difficulty", "🗣️ Voice Mode", "📊 8 Questions"].map(f => (
                                <span key={f} style={{
                                    padding: "4px 12px", borderRadius: 20,
                                    background: "var(--orange-muted)", color: "var(--orange-light)",
                                    fontSize: 11, fontFamily: "monospace",
                                }}>{f}</span>
                            ))}
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    // ── Render: Results ───────────────────────────────────────────────────────
    if (phase === "result") {
        const total = sessionScores.reduce((s, r) => s + r.score, 0);
        const avg   = sessionScores.length ? (total / sessionScores.length).toFixed(1) : 0;
        const correct = sessionScores.filter(r => r.correct).length;

        return (
            <div className="app-container">
                <header className="header">
                    <div className="logo"><span className="logo-icon">&lt;/&gt;</span><h1>RIPIS</h1></div>
                    <p className="tagline">Interview Complete</p>
                </header>

                <main style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1rem" }}>
                    <div className="glass-card panel" style={{ textAlign: "center" }}>
                        <InterviewerAvatar isSpeaking={isSpeaking} mood="encouraging" />
                        <h2 style={{ color: "var(--orange-primary)", margin: "1rem 0 0.25rem" }}>
                            Interview Complete!
                        </h2>
                        <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
                            Topic: <strong style={{ color: "var(--text-primary)" }}>{topicInput}</strong>
                        </p>

                        {/* Summary stats */}
                        <div style={{ display: "flex", justifyContent: "center", gap: "2rem", marginBottom: "2rem", flexWrap: "wrap" }}>
                            {[
                                { label: "Avg Score", value: avg + "/10", color: "#4A90D9" },
                                { label: "Correct",   value: `${correct}/${sessionScores.length}`, color: "#27AE60" },
                                { label: "Questions", value: sessionScores.length, color: "#F39C12" },
                            ].map(({ label, value, color }) => (
                                <div key={label} style={{ textAlign: "center" }}>
                                    <div style={{ fontSize: "2rem", fontWeight: "bold", color, fontFamily: "monospace" }}>{value}</div>
                                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>{label}</div>
                                </div>
                            ))}
                        </div>

                        {/* Per-question breakdown */}
                        <div style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 10, marginBottom: "2rem" }}>
                            {sessionScores.map((r, i) => (
                                <div key={i} style={{
                                    display: "flex", alignItems: "center", gap: 12,
                                    padding: "10px 14px", borderRadius: 10,
                                    background: r.correct ? "#27AE6011" : "#E74C3C11",
                                    border: `1px solid ${r.correct ? "#27AE6033" : "#E74C3C33"}`,
                                }}>
                                    <span style={{ fontSize: 18 }}>{r.correct ? "✅" : "❌"}</span>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: 0,
                                            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                            Q{i + 1}: {r.q}
                                        </p>
                                    </div>
                                    <DiffBadge diff={r.diff} />
                                    <ScoreRing score={r.score} />
                                </div>
                            ))}
                        </div>

                        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                            <button className="btn btn-primary" onClick={restart}>
                                Try Another Topic
                            </button>
                            <button className="btn" onClick={logout}
                                style={{ background: "var(--black-elevated)", color: "var(--text-secondary)" }}>
                                Logout
                            </button>
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    // ── Render: Interview ─────────────────────────────────────────────────────
    return (
        <div className="app-container">
            <header className="header">
                <div className="logo"><span className="logo-icon">&lt;/&gt;</span><h1>RIPIS</h1></div>
                <p className="tagline">Live Interview — {topicInput}</p>
            </header>

            <main className="main-grid">
                {/* ── Left sidebar: Avatar + Camera ── */}
                <aside className="sidebar" style={{ gap: "1rem" }}>
                    {/* User */}
                    <div className="glass-card user-info">
                        <span className="user-name">👤 {user?.username}</span>
                        <button className="logout-btn" onClick={logout}>Exit</button>
                    </div>

                    {/* Avatar */}
                    <div className="glass-card panel" style={{ textAlign: "center" }}>
                        <p style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "monospace", marginBottom: 8 }}>
                            YOUR INTERVIEWER
                        </p>
                        <InterviewerAvatar isSpeaking={isSpeaking} mood={avatarMood} />
                        {avatarText && (
                            <div style={{
                                marginTop: 12, padding: "8px 12px",
                                background: "var(--black-elevated)", borderRadius: 8,
                                fontSize: 11, color: "var(--text-secondary)",
                                fontStyle: "italic", lineHeight: 1.5,
                                maxHeight: 80, overflowY: "auto",
                            }}>
                                "{avatarText}"
                            </div>
                        )}

                        {/* Voice toggle */}
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, justifyContent: "center" }}>
                            <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>🔊 VOICE</span>
                            <label className="toggle-switch">
                                <input type="checkbox" checked={voiceEnabled}
                                    onChange={e => {
                                        setVoiceEnabled(e.target.checked);
                                        if (!e.target.checked) window.speechSynthesis?.cancel();
                                    }} />
                                <span className="slider" />
                            </label>
                        </div>
                    </div>

                    {/* Camera */}
                    <div className="glass-card panel" style={{ textAlign: "center" }}>
                        <p style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "monospace", marginBottom: 8 }}>
                            EXPRESSION DETECTION
                        </p>
                        <CameraPanel
                            videoRef={videoRef}
                            canvasRef={canvasRef}
                            expression={expression}
                            ready={camReady}
                            error={camError}
                            onOverride={setExpressionOverride}
                        />
                    </div>

                    {/* Syllabus */}
                    <div className="glass-card panel">
                        <h3 className="panel-title">
                            <span className="panel-icon">📋</span> Syllabus
                        </h3>
                        <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                            {syllabus.map((s, i) => (
                                <li key={i} style={{
                                    fontSize: 11, color: "var(--text-secondary)",
                                    fontFamily: "monospace", padding: "4px 0",
                                    borderBottom: "1px solid var(--glass-border)",
                                    display: "flex", alignItems: "center", gap: 6,
                                }}>
                                    <span style={{ color: "var(--orange-primary)", opacity: 0.6 }}>▸</span> {s}
                                </li>
                            ))}
                        </ul>
                    </div>
                </aside>

                {/* ── Main content ── */}
                <section className="content glass-card results-container" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    {error && <div className="message error">{error}</div>}

                    {/* Progress bar */}
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace", whiteSpace: "nowrap" }}>
                            Q {questionNum} / 8
                        </span>
                        <div style={{ flex: 1, height: 4, background: "var(--black-elevated)", borderRadius: 2 }}>
                            <div style={{
                                height: "100%", borderRadius: 2,
                                background: "var(--orange-primary)",
                                width: `${(questionNum / 8) * 100}%`,
                                transition: "width 0.5s ease",
                            }} />
                        </div>
                        <DiffBadge diff={difficulty} />
                    </div>

                    {/* Current question */}
                    {currentQ && (
                        <div className="glass-card result-card concept" style={{ padding: "1.25rem" }}>
                            <div className="card-header">
                                <span className="card-icon">❓</span>
                                <h3>Question {questionNum}</h3>
                            </div>
                            <p style={{ marginTop: 8, lineHeight: 1.7, fontSize: "1rem" }}>{currentQ}</p>
                        </div>
                    )}

                    {/* Feedback panel */}
                    {showFeedback && feedback && (
                        <div className="glass-card result-card" style={{
                            padding: "1.25rem",
                            borderLeft: `3px solid ${feedback.is_correct ? "#27AE60" : "#E74C3C"}`,
                            animation: "fadeIn 0.4s ease",
                        }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                                <span style={{ fontSize: 24 }}>{feedback.is_correct ? "✅" : "❌"}</span>
                                <div style={{ flex: 1 }}>
                                    <p style={{ fontWeight: "bold", color: feedback.is_correct ? "#27AE60" : "#E74C3C" }}>
                                        {feedback.is_correct ? "Correct!" : "Not quite right"}
                                    </p>
                                    <p style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>
                                        {feedback.encouragement}
                                    </p>
                                </div>
                                <ScoreRing score={feedback.score} />
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <div>
                                    <p style={{ fontSize: 11, color: "var(--orange-primary)", fontFamily: "monospace", marginBottom: 4 }}>
                                        FEEDBACK
                                    </p>
                                    <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                                        {feedback.feedback}
                                    </p>
                                </div>
                                <div>
                                    <p style={{ fontSize: 11, color: "#4A90D9", fontFamily: "monospace", marginBottom: 4 }}>
                                        IDEAL ANSWER
                                    </p>
                                    <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                                        {feedback.ideal_answer}
                                    </p>
                                </div>
                                {feedback.hint && (
                                    <div style={{
                                        padding: "10px 14px", borderRadius: 8,
                                        background: "#F39C1211", border: "1px solid #F39C1233",
                                    }}>
                                        <p style={{ fontSize: 11, color: "#F39C12", fontFamily: "monospace", marginBottom: 4 }}>
                                            💡 HINT FOR NEXT TIME
                                        </p>
                                        <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{feedback.hint}</p>
                                    </div>
                                )}
                            </div>

                            {!feedback.session_complete && (
                                <p style={{
                                    marginTop: 12, fontSize: 11, color: "var(--text-muted)",
                                    fontFamily: "monospace", textAlign: "center",
                                    animation: "pulse 1.5s infinite",
                                }}>
                                    Next question loading...
                                </p>
                            )}
                        </div>
                    )}

                    {/* Answer input */}
                    {!showFeedback && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <label style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>
                                YOUR ANSWER
                            </label>
                            <textarea
                                value={answer}
                                onChange={e => setAnswer(e.target.value)}
                                placeholder="Type your answer here..."
                                rows={5}
                                style={{
                                    width: "100%", padding: "12px 16px",
                                    borderRadius: 10, border: "1.5px solid var(--glass-border)",
                                    background: "var(--black-elevated)",
                                    color: "var(--text-primary)", fontSize: "0.9rem",
                                    fontFamily: "var(--font-mono, monospace)",
                                    resize: "vertical", outline: "none", lineHeight: 1.6,
                                    transition: "border-color 0.2s",
                                }}
                                onFocus={e => e.target.style.borderColor = "var(--orange-primary)"}
                                onBlur={e => e.target.style.borderColor = "var(--glass-border)"}
                                disabled={loading}
                            />
                            <button
                                className="btn btn-primary"
                                onClick={submitAnswer}
                                disabled={loading || !answer.trim()}
                                style={{ alignSelf: "flex-end", padding: "10px 28px" }}
                            >
                                {loading ? "Evaluating..." : "Submit Answer →"}
                            </button>
                        </div>
                    )}
                </section>
            </main>

            <style>{`
                @keyframes fadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
                @keyframes pulse  { 0%,100%{opacity:1} 50%{opacity:0.4} }
            `}</style>
        </div>
    );
}
