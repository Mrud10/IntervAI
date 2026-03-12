/**
 * CameraPanel.jsx
 *
 * Renders the live webcam feed with face-api canvas overlay.
 * Shows expression badge + manual override buttons for demo/fallback.
 *
 * Props:
 *   videoRef      - ref from useFaceExpression
 *   canvasRef     - ref from useFaceExpression
 *   expression    - "happy" | "neutral" | "worried"
 *   ready         - boolean, camera is live
 *   error         - string | null
 *   onOverride    - (expr) => void  — manual expression override
 */

import React from "react";

const EXPR_META = {
    happy:   { emoji: "😊", label: "Confident",  color: "#27AE60" },
    neutral: { emoji: "😐", label: "Calm",       color: "#4A90D9" },
    worried: { emoji: "😟", label: "Uncertain",  color: "#E67E22" },
};

export default function CameraPanel({ videoRef, canvasRef, expression, ready, error, onOverride }) {
    const meta = EXPR_META[expression] || EXPR_META.neutral;

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/* Camera feed */}
            <div style={{
                position: "relative",
                width: 240,
                height: 180,
                borderRadius: 12,
                overflow: "hidden",
                border: `2px solid ${meta.color}`,
                boxShadow: `0 0 12px ${meta.color}44`,
                background: "#0a0a0a",
                transition: "border-color 0.4s, box-shadow 0.4s",
            }}>
                {/* Live video */}
                <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        transform: "scaleX(-1)", // mirror
                        display: ready ? "block" : "none",
                    }}
                />

                {/* face-api detection canvas overlay */}
                <canvas
                    ref={canvasRef}
                    style={{
                        position: "absolute",
                        top: 0, left: 0,
                        width: "100%",
                        height: "100%",
                        transform: "scaleX(-1)",
                        pointerEvents: "none",
                    }}
                />

                {/* Placeholder when not ready */}
                {!ready && (
                    <div style={{
                        width: "100%", height: "100%",
                        display: "flex", flexDirection: "column",
                        alignItems: "center", justifyContent: "center",
                        gap: 8, color: "var(--text-muted)",
                    }}>
                        <span style={{ fontSize: 32 }}>📷</span>
                        <span style={{ fontSize: 11, fontFamily: "monospace" }}>
                            {error ? "Camera unavailable" : "Starting camera..."}
                        </span>
                    </div>
                )}

                {/* LIVE badge */}
                {ready && (
                    <div style={{
                        position: "absolute", top: 8, left: 8,
                        background: "rgba(220,38,38,0.85)",
                        borderRadius: 4, padding: "2px 7px",
                        fontSize: 10, fontWeight: "bold",
                        color: "white", fontFamily: "monospace",
                        letterSpacing: 1,
                        display: "flex", alignItems: "center", gap: 4,
                    }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "white", animation: "livePulse 1s infinite" }} />
                        LIVE
                    </div>
                )}

                {/* Expression badge */}
                <div style={{
                    position: "absolute", bottom: 8, left: 8, right: 8,
                    background: "rgba(0,0,0,0.65)",
                    borderRadius: 6, padding: "4px 8px",
                    display: "flex", alignItems: "center", gap: 6,
                    backdropFilter: "blur(4px)",
                }}>
                    <span style={{ fontSize: 16 }}>{meta.emoji}</span>
                    <span style={{ fontSize: 10, color: meta.color, fontFamily: "monospace", fontWeight: "bold" }}>
                        {meta.label.toUpperCase()}
                    </span>
                    <div style={{
                        marginLeft: "auto",
                        width: 8, height: 8, borderRadius: "50%",
                        background: meta.color,
                        animation: "livePulse 1.5s infinite",
                    }} />
                </div>
            </div>

            {/* Manual override (for demo / fallback) */}
            <div style={{ display: "flex", gap: 4 }}>
                {Object.entries(EXPR_META).map(([key, { emoji, label, color }]) => (
                    <button
                        key={key}
                        onClick={() => onOverride(key)}
                        title={`Simulate: ${label}`}
                        style={{
                            flex: 1,
                            padding: "5px 0",
                            borderRadius: 8,
                            border: `1.5px solid ${expression === key ? color : "transparent"}`,
                            background: expression === key ? `${color}22` : "var(--black-elevated)",
                            color: expression === key ? color : "var(--text-muted)",
                            cursor: "pointer",
                            fontSize: 13,
                            transition: "all 0.2s",
                        }}
                    >
                        {emoji}
                    </button>
                ))}
            </div>
            <p style={{ fontSize: 9, color: "var(--text-muted)", textAlign: "center", fontFamily: "monospace" }}>
                AUTO-DETECT{ready ? " ACTIVE" : " UNAVAILABLE"} · TAP TO OVERRIDE
            </p>

            {error && (
                <p style={{ fontSize: 10, color: "var(--error)", textAlign: "center" }}>{error}</p>
            )}

            <style>{`
                @keyframes livePulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
            `}</style>
        </div>
    );
}
