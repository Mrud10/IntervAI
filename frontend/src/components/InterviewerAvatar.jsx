/**
 * InterviewerAvatar.jsx
 *
 * Animated SVG interviewer avatar.
 * - Mouth animates while `isSpeaking` is true
 * - Eyes blink periodically
 * - Mood changes eyebrow shape: "neutral" | "encouraging" | "thinking" | "serious"
 */

import React, { useEffect, useRef, useState } from "react";

const MOOD_COLORS = {
    neutral:     { iris: "#4A90D9", brow: "#3a2a1a" },
    encouraging: { iris: "#27AE60", brow: "#3a2a1a" },
    thinking:    { iris: "#8E44AD", brow: "#3a2a1a" },
    serious:     { iris: "#C0392B", brow: "#3a2a1a" },
};

export default function InterviewerAvatar({ isSpeaking = false, mood = "neutral" }) {
    const [blink, setBlink]   = useState(false);
    const [mouth, setMouth]   = useState(0); // 0-1 openness
    const blinkTimer = useRef(null);
    const mouthTimer = useRef(null);

    // Blink randomly every 3-6s
    useEffect(() => {
        const scheduleBlink = () => {
            blinkTimer.current = setTimeout(() => {
                setBlink(true);
                setTimeout(() => {
                    setBlink(false);
                    scheduleBlink();
                }, 150);
            }, 3000 + Math.random() * 3000);
        };
        scheduleBlink();
        return () => clearTimeout(blinkTimer.current);
    }, []);

    // Animate mouth when speaking
    useEffect(() => {
        clearInterval(mouthTimer.current);
        if (isSpeaking) {
            mouthTimer.current = setInterval(() => {
                setMouth(Math.random());
            }, 120);
        } else {
            setMouth(0);
        }
        return () => clearInterval(mouthTimer.current);
    }, [isSpeaking]);

    const { iris, brow } = MOOD_COLORS[mood] || MOOD_COLORS.neutral;
    const eyeHeight = blink ? 1 : 10;

    // Brow shapes per mood
    const leftBrow  = mood === "thinking" ? "M 72,58 Q 85,52 98,55"
                    : mood === "serious"  ? "M 72,54 Q 85,54 98,54"
                    : "M 72,56 Q 85,50 98,54";
    const rightBrow = mood === "thinking" ? "M 102,55 Q 115,52 128,58"
                    : mood === "serious"  ? "M 102,54 Q 115,54 128,54"
                    : "M 102,54 Q 115,50 128,56";

    const mouthOpen = 2 + mouth * 10;
    const mouthPath = `M 85,128 Q 100,${128 + mouthOpen} 115,128`;

    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            {/* Glow ring when speaking */}
            <div style={{
                borderRadius: "50%",
                padding: 4,
                background: isSpeaking
                    ? "conic-gradient(from 0deg, #ff6600, #ff8533, #ff6600)"
                    : "transparent",
                boxShadow: isSpeaking ? "0 0 20px rgba(255,102,0,0.5)" : "none",
                transition: "box-shadow 0.3s ease",
                animation: isSpeaking ? "spin 2s linear infinite" : "none",
            }}>
                <svg
                    width="160"
                    height="180"
                    viewBox="0 0 200 220"
                    xmlns="http://www.w3.org/2000/svg"
                    style={{
                        borderRadius: "50%",
                        background: "#1a1a1a",
                        display: "block",
                        animation: isSpeaking ? "avatarBob 0.6s ease-in-out infinite alternate" : "none",
                    }}
                >
                    {/* Neck */}
                    <rect x="85" y="175" width="30" height="35" rx="8" fill="#D4956A" />

                    {/* Head */}
                    <ellipse cx="100" cy="105" rx="68" ry="80" fill="#D4956A" />

                    {/* Hair */}
                    <ellipse cx="100" cy="40" rx="68" ry="42" fill="#2C1810" />
                    <rect x="32" y="40" width="12" height="50" rx="6" fill="#2C1810" />
                    <rect x="156" y="40" width="12" height="50" rx="6" fill="#2C1810" />

                    {/* Ears */}
                    <ellipse cx="33" cy="108" rx="10" ry="14" fill="#C4855A" />
                    <ellipse cx="167" cy="108" rx="10" ry="14" fill="#C4855A" />

                    {/* Glasses frame */}
                    <circle cx="80" cy="100" r="22" fill="none" stroke="#333" strokeWidth="3" opacity="0.6" />
                    <circle cx="120" cy="100" r="22" fill="none" stroke="#333" strokeWidth="3" opacity="0.6" />
                    <line x1="102" y1="100" x2="98" y2="100" stroke="#333" strokeWidth="2.5" opacity="0.6" />
                    <line x1="34" y1="100" x2="58" y2="100" stroke="#333" strokeWidth="2.5" opacity="0.6" />
                    <line x1="142" y1="100" x2="166" y2="100" stroke="#333" strokeWidth="2.5" opacity="0.6" />

                    {/* Eyes */}
                    <ellipse cx="80" cy="100" rx="10" ry={eyeHeight} fill="white" />
                    <ellipse cx="120" cy="100" rx="10" ry={eyeHeight} fill="white" />
                    {!blink && <>
                        <circle cx="82" cy="100" r="5" fill={iris} />
                        <circle cx="122" cy="100" r="5" fill={iris} />
                        <circle cx="84" cy="98" r="2" fill="white" opacity="0.8" />
                        <circle cx="124" cy="98" r="2" fill="white" opacity="0.8" />
                    </>}

                    {/* Eyebrows */}
                    <path d={leftBrow}  stroke={brow} strokeWidth="3" fill="none" strokeLinecap="round"
                        style={{ transition: "d 0.3s ease" }} />
                    <path d={rightBrow} stroke={brow} strokeWidth="3" fill="none" strokeLinecap="round"
                        style={{ transition: "d 0.3s ease" }} />

                    {/* Nose */}
                    <path d="M 97,110 Q 100,120 103,110" stroke="#B8744A" strokeWidth="2" fill="none" strokeLinecap="round" />

                    {/* Mouth */}
                    <path d={mouthPath} stroke="#8B3A2A" strokeWidth="2.5" fill={isSpeaking ? "#5a1a1a" : "none"}
                        strokeLinecap="round" style={{ transition: "d 0.1s ease" }} />

                    {/* Tie / collar */}
                    <path d="M 85,185 L 100,215 L 115,185 Q 100,178 85,185Z" fill="#ff6600" opacity="0.9" />
                    <rect x="75" y="183" width="50" height="8" rx="4" fill="#2C1810" />
                </svg>
            </div>

            {/* Speaking waveform */}
            <div style={{ display: "flex", gap: 3, height: 24, alignItems: "center" }}>
                {isSpeaking
                    ? [4, 8, 14, 10, 16, 8, 4].map((h, i) => (
                        <div key={i} style={{
                            width: 4,
                            height: h,
                            background: "var(--orange-primary)",
                            borderRadius: 2,
                            animation: `wave 0.7s ${i * 0.08}s ease-in-out infinite alternate`,
                        }} />
                    ))
                    : <span style={{ color: "var(--text-muted)", fontSize: 11, fontFamily: "monospace" }}>● READY</span>
                }
            </div>

            <style>{`
                @keyframes avatarBob { from { transform:translateY(0); } to { transform:translateY(-5px); } }
                @keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }
                @keyframes wave { from { transform:scaleY(0.4); } to { transform:scaleY(1); } }
            `}</style>
        </div>
    );
}
