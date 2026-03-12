/**
 * useFaceExpression.js
 *
 * Loads face-api.js models from CDN and detects facial expressions
 * from a live webcam stream every 800ms.
 *
 * Usage:
 *   const { expression, videoRef, canvasRef, ready, error } = useFaceExpression();
 *
 * Returns one of: "happy" | "worried" | "neutral"
 *   - happy   ← face-api "happy"
 *   - worried ← face-api "sad" | "fearful" | "angry" | "disgusted"
 *   - neutral ← face-api "neutral" | "surprised" | fallback
 */

import { useEffect, useRef, useState, useCallback } from "react";

const MODELS_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
const POLL_MS = 800;

// Map raw face-api emotion labels → our 3 states
function mapEmotion(expressions) {
    if (!expressions) return "neutral";
    // expressions is an object: { happy: 0.9, sad: 0.02, ... }
    const sorted = Object.entries(expressions).sort((a, b) => b[1] - a[1]);
    const top = sorted[0]?.[0];

    if (top === "happy") return "happy";
    if (["sad", "fearful", "angry", "disgusted"].includes(top)) return "worried";
    return "neutral";
}

export function useFaceExpression() {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const intervalRef = useRef(null);

    const [expression, setExpression] = useState("neutral");
    const [ready, setReady] = useState(false);
    const [error, setError] = useState(null);

    const loadModels = useCallback(async () => {
        if (!window.faceapi) {
            setError("face-api.js not loaded. Add the CDN script to index.html.");
            return false;
        }
        try {
            await Promise.all([
                window.faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URL),
                window.faceapi.nets.faceExpressionNet.loadFromUri(MODELS_URL),
            ]);
            return true;
        } catch (e) {
            setError("Failed to load face-api models: " + e.message);
            return false;
        }
    }, []);

    const startCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 320, height: 240, facingMode: "user" },
            });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play();
            }
            return true;
        } catch (e) {
            setError("Camera access denied: " + e.message);
            return false;
        }
    }, []);

    const detect = useCallback(async () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !window.faceapi) return;

        const result = await window.faceapi
            .detectSingleFace(video, new window.faceapi.TinyFaceDetectorOptions())
            .withFaceExpressions();

        if (result) {
            // Draw detection box on canvas overlay
            const dims = window.faceapi.matchDimensions(canvas, video, true);
            const resized = window.faceapi.resizeResults(result, dims);
            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            window.faceapi.draw.drawDetections(canvas, [resized]);

            const mapped = mapEmotion(result.expressions);
            setExpression(mapped);
        }
    }, []);

    useEffect(() => {
        let active = true;

        (async () => {
            const modelsOk = await loadModels();
            if (!active || !modelsOk) return;

            const camOk = await startCamera();
            if (!active || !camOk) return;

            setReady(true);
            intervalRef.current = setInterval(detect, POLL_MS);
        })();

        return () => {
            active = false;
            clearInterval(intervalRef.current);
            // Stop camera tracks
            const stream = videoRef.current?.srcObject;
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, [loadModels, startCamera, detect]);

    return { expression, videoRef, canvasRef, ready, error };
}
