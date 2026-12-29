import { useEffect, useRef, useState } from "react";
import styles from "../styles/videoComponent.module.css";

export default function LiveCaptions({ socket, localStream }) {
    const [isActive, setIsActive] = useState(false);
    const [isConnecting, setIsConnecting] = useState(false);
    const [isRoomReady, setIsRoomReady] = useState(false);
    const [error, setError] = useState("");
    const [finalLines, setFinalLines] = useState([]);
    const [interimBySpeaker, setInterimBySpeaker] = useState({});
    const mediaRecorderRef = useRef(null);
    const pendingStartRef = useRef(false);
    const localStreamRef = useRef(localStream);
    const lineIdRef = useRef(0);

    useEffect(() => {
        localStreamRef.current = localStream;
    }, [localStream]);

    useEffect(() => {
        if (!socket) return undefined;

        const startRecording = () => {
            const audioTrack = localStreamRef.current
                ?.getAudioTracks()
                .find((track) => track.readyState === "live" && track.enabled);

            if (!audioTrack) {
                pendingStartRef.current = false;
                setIsConnecting(false);
                setError("Turn on your microphone to use live captions.");
                socket.emit("stop-transcription");
                return;
            }

            try {
                const stream = new MediaStream([audioTrack]);
                const mimeType = ["audio/webm;codecs=opus", "audio/webm"]
                    .find((type) => MediaRecorder.isTypeSupported?.(type));
                const recorder = mimeType
                    ? new MediaRecorder(stream, { mimeType })
                    : new MediaRecorder(stream);

                recorder.ondataavailable = (event) => {
                    if (event.data.size > 0 && socket.connected) {
                        socket.emit("audio-chunk", event.data);
                    }
                };
                recorder.onerror = () => {
                    setError("Your browser could not capture microphone audio.");
                    setIsActive(false);
                    setIsConnecting(false);
                    socket.emit("stop-transcription");
                    if (recorder.state !== "inactive") recorder.stop();
                };
                recorder.onstop = () => {
                    if (mediaRecorderRef.current === recorder) {
                        mediaRecorderRef.current = null;
                        setIsActive(false);
                        socket.emit("stop-transcription");
                    }
                };

                recorder.start(250);
                mediaRecorderRef.current = recorder;
                pendingStartRef.current = false;
                setIsConnecting(false);
                setIsActive(true);
                setError("");
            } catch (startError) {
                console.error("Could not start caption audio capture:", startError);
                pendingStartRef.current = false;
                setIsConnecting(false);
                setError("Could not start microphone capture in this browser.");
                socket.emit("stop-transcription");
            }
        };

        const handleRoomJoined = () => setIsRoomReady(true);
        const handleStatus = ({ active }) => {
            if (active && pendingStartRef.current) {
                startRecording();
            } else if (!active) {
                setIsActive(false);
                setIsConnecting(false);
            }
        };
        const handleError = ({ message }) => {
            pendingStartRef.current = false;
            setIsConnecting(false);
            setIsActive(false);
            setError(message || "Live captions could not be started.");
            if (mediaRecorderRef.current?.state !== "inactive") {
                mediaRecorderRef.current?.stop();
            }
            mediaRecorderRef.current = null;
        };
        const handleTranscript = ({ speakerId, speakerName, text, isFinal, timestamp }) => {
            if (!text) return;

            if (isFinal) {
                setFinalLines((previous) => [
                    ...previous.slice(-29),
                    { id: `${speakerId}-${timestamp}-${lineIdRef.current++}`, speakerName, text },
                ]);
                setInterimBySpeaker((previous) => {
                    const updated = { ...previous };
                    delete updated[speakerId];
                    return updated;
                });
            } else {
                setInterimBySpeaker((previous) => ({
                    ...previous,
                    [speakerId]: { speakerName, text },
                }));
            }
        };

        socket.on("room-joined", handleRoomJoined);
        socket.on("transcription-status", handleStatus);
        socket.on("transcription-error", handleError);
        socket.on("transcript-update", handleTranscript);

        return () => {
            pendingStartRef.current = false;
            if (mediaRecorderRef.current?.state !== "inactive") {
                mediaRecorderRef.current?.stop();
            }
            mediaRecorderRef.current = null;
            socket.emit("stop-transcription");
            socket.off("room-joined", handleRoomJoined);
            socket.off("transcription-status", handleStatus);
            socket.off("transcription-error", handleError);
            socket.off("transcript-update", handleTranscript);
        };
    }, [socket]);

    const stopStreaming = () => {
        pendingStartRef.current = false;
        if (mediaRecorderRef.current?.state !== "inactive") {
            mediaRecorderRef.current?.stop();
        }
        mediaRecorderRef.current = null;
        socket?.emit("stop-transcription");
        setIsActive(false);
        setIsConnecting(false);
        setError("");
    };

    const startStreaming = () => {
        if (!socket?.connected || !isRoomReady) {
            setError("Connecting to the meeting. Try again in a moment.");
            return;
        }

        const audioTrack = localStreamRef.current
            ?.getAudioTracks()
            .find((track) => track.readyState === "live" && track.enabled);
        if (!audioTrack) {
            setError("Turn on your microphone to use live captions.");
            return;
        }
        if (typeof MediaRecorder === "undefined") {
            setError("Live captions are not supported by this browser.");
            return;
        }

        pendingStartRef.current = true;
        setError("");
        setIsConnecting(true);
        socket.emit("start-transcription");
    };

    return (
        <section className={styles.liveCaptions} aria-label="Live captions">
            <header className={styles.captionHeader}>
                <strong>Live captions</strong>
                <button
                    type="button"
                    className={styles.captionToggle}
                    onClick={isActive || isConnecting ? stopStreaming : startStreaming}
                    disabled={!socket}
                >
                    {isConnecting ? "Connecting…" : isActive ? "Turn off" : "Turn on"}
                </button>
            </header>
            {error && <p className={styles.captionError} role="status">{error}</p>}
            <div className={styles.captionFeed} aria-live="polite">
                {finalLines.map((line) => (
                    <p key={line.id}>
                        <strong>{line.speakerName}: </strong>{line.text}
                    </p>
                ))}
                {Object.entries(interimBySpeaker).map(([speakerId, line]) => (
                    <p className={styles.captionInterim} key={speakerId}>
                        <strong>{line.speakerName}: </strong>{line.text}
                    </p>
                ))}
                {!finalLines.length && !Object.keys(interimBySpeaker).length && !error && (
                    <p className={styles.captionPlaceholder}>
                        Turn on captions to see the conversation here.
                    </p>
                )}
            </div>
        </section>
    );
}
