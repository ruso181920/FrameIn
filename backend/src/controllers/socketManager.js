import { Server } from "socket.io"
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { User } from "../models/users.model.js";
import { DeepgramClient } from "@deepgram/sdk";
import { MeetingSummary } from "../models/meetingSummary.model.js";
import { generateMeetingSummary } from "../services/meetingSummary.service.js";


let connections = Object.create(null);
let messages = Object.create(null);
const activeTranscriptions = new Map();
const startingTranscriptions = new Set();
const transcriptionAbortControllers = new Map();
const roomSessions = new Map();
const MAX_TRANSCRIPT_CHARACTERS = 120000;
const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

const getMeetingCode = (roomId) => {
    try {
        return decodeURIComponent(new URL(roomId).pathname.replace(/^\/+|\/+$/g, "")) || "meeting";
    } catch {
        return roomId.slice(0, 200);
    }
};

const cleanupTranscription = (socketId) => {
    transcriptionAbortControllers.get(socketId)?.abort();
    transcriptionAbortControllers.delete(socketId);

    const session = activeTranscriptions.get(socketId);
    if (!session) return;

    if (session.keepAliveInterval) {
        clearInterval(session.keepAliveInterval);
    }

    activeTranscriptions.delete(socketId);
    try {
        session.connection.close();
    } catch (error) {
        console.error(`Error closing Deepgram stream for ${socketId}:`, error);
    }
};

const finalizeTranscription = async (socketId) => {
    const session = activeTranscriptions.get(socketId);
    if (!session) return;

    if (!session.finalizePromise) {
        session.finalizePromise = (async () => {
            await wait(250);
            if (activeTranscriptions.get(socketId) !== session) return;

            try {
                if (session.connection.readyState === 1) {
                    session.connection.sendFinalize({ type: "Finalize" });
                }
            } catch (error) {
                console.error(`Could not finalize Deepgram stream for ${socketId}:`, error);
            }

            await wait(1000);
            if (activeTranscriptions.get(socketId) === session) {
                cleanupTranscription(socketId);
            }
        })();
    }

    await session.finalizePromise;
};

const flushTranscription = async (socketId) => {
    const session = activeTranscriptions.get(socketId);
    if (!session) return;

    try {
        if (session.connection.readyState === 1) {
            session.connection.sendFinalize({ type: "Finalize" });
        }
    } catch (error) {
        console.error(`Could not flush Deepgram transcript for ${socketId}:`, error);
    }

    await wait(250);
};

export const connectToSocket = (server, allowedOrigins) => {
    const io = new Server(server, {
        cors: {
            origin: allowedOrigins,
            methods: ["GET", "POST"],
            credentials: false
        },
        allowRequest: (request, callback) => {
            const origin = request.headers.origin;
            callback(null, Boolean(origin && allowedOrigins.includes(origin)));
        },
    });

    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token;
        if (!token) {
            socket.data.user = null;
            return next();
        }
        if (typeof token !== "string" || token.length > 128) {
            return next(new Error("Invalid authentication token."));
        }

        try {
            const user = await User.findOne({ token }).select("_id username name");
            if (!user) {
                return next(new Error("Invalid authentication token."));
            }
            socket.data.user = user;
            return next();
        } catch (error) {
            console.error("Could not authenticate meeting socket:", error);
            return next(new Error("Could not authenticate meeting connection."));
        }
    });


    io.on("connection", (socket) => {

        socket.on("join-call", (path, userName) => {
            if (socket.data.roomId || typeof path !== "string" || path.length === 0 || path.length > 2048) return;

            if (connections[path] === undefined) {
                connections[path] = []
            }
            connections[path].push(socket.id)
            socket.join(path);
            socket.data.roomId = path;
            socket.data.userName = socket.data.user?.name ||
                (typeof userName === "string" && userName.trim()
                    ? `Guest (${userName.trim().slice(0, 56)})`
                    : `Guest ${socket.id.slice(-6)}`);
            let roomSession = roomSessions.get(path);
            if (!roomSession) {
                roomSession = {
                    sessionId: randomUUID(),
                    summaryAccessToken: randomBytes(32).toString("hex"),
                    meetingCode: getMeetingCode(path),
                    transcript: [],
                    transcriptCharacters: 0,
                    summaryId: null,
                    summaryPromise: null,
                };
                roomSessions.set(path, roomSession);
            }
            socket.data.sessionId = roomSession.sessionId;

            for (let a = 0; a < connections[path].length; a++) {
                io.to(connections[path][a]).emit("user-joined", socket.id, connections[path])
            }

            if (messages[path] !== undefined) {
                for (let a = 0; a < messages[path].length; ++a) {
                    io.to(socket.id).emit("chat-message", messages[path][a]['data'],
                        messages[path][a]['sender'], messages[path][a]['socket-id-sender'])
                }
            }

            socket.emit("room-joined", { sessionId: roomSession.sessionId });

        })

        socket.on("signal", (toId, message) => {
            const recipient = io.sockets.sockets.get(toId);
            if (
                !socket.data.roomId ||
                typeof message !== "string" ||
                message.length > 256 * 1024 ||
                recipient?.data.roomId !== socket.data.roomId
            ) return;
            io.to(toId).emit("signal", socket.id, message);
        })

        socket.on("chat-message", (data) => {
            const roomId = socket.data.roomId;
            if (!roomId || typeof data !== "string" || !data.trim()) return;

            const cleanMessage = data.trim().slice(0, 2000);
            const senderName = socket.data.userName || "Guest";
            if (!messages[roomId]) messages[roomId] = [];
            messages[roomId].push({ data: cleanMessage, sender: senderName, "socket-id-sender": socket.id });
            if (messages[roomId].length > 500) messages[roomId].shift();
            io.to(roomId).emit("chat-message", cleanMessage, senderName, socket.id);
        })

        socket.on("start-transcription", async () => {
            if (activeTranscriptions.has(socket.id) || startingTranscriptions.has(socket.id)) return;

            if (!socket.data.roomId) {
                socket.emit("transcription-error", { message: "Join a meeting before starting captions." });
                return;
            }

            if (!process.env.DEEPGRAM_API_KEY) {
                socket.emit("transcription-error", {
                    message: "Set DEEPGRAM_API_KEY in backend/.env and restart the backend to enable captions.",
                });
                return;
            }

            startingTranscriptions.add(socket.id);
            const abortController = new AbortController();
            transcriptionAbortControllers.set(socket.id, abortController);
            let session;

            try {
                const deepgram = new DeepgramClient();
                const connection = await deepgram.listen.v1.connect({
                    model: "nova-3",
                    language: "en",
                    smart_format: "true",
                    punctuate: "true",
                    interim_results: "true",
                    abortSignal: abortController.signal,
                });

                session = { connection, keepAliveInterval: null };
                activeTranscriptions.set(socket.id, session);

                connection.on("message", (data) => {
                    if (data.type !== "Results") return;

                    const text = data.channel?.alternatives?.[0]?.transcript;
                    if (!text) return;

                    if (data.is_final) {
                        const roomSession = roomSessions.get(socket.data.roomId);
                        if (roomSession) {
                            const line = {
                                speakerName: socket.data.userName || "Guest",
                                text: text.slice(0, 2000),
                                timestamp: new Date(),
                            };
                            roomSession.transcript.push(line);
                            roomSession.transcriptCharacters += line.text.length;
                            while (
                                roomSession.transcriptCharacters > MAX_TRANSCRIPT_CHARACTERS &&
                                roomSession.transcript.length > 1
                            ) {
                                roomSession.transcriptCharacters -= roomSession.transcript.shift().text.length;
                            }
                        }
                    }

                    io.to(socket.data.roomId).emit("transcript-update", {
                        speakerId: socket.id,
                        speakerName: socket.data.userName || "Guest",
                        text,
                        isFinal: data.is_final,
                        timestamp: Date.now(),
                    });
                });

                connection.on("error", (error) => {
                    console.error(`Deepgram stream error for ${socket.id}:`, error);
                    socket.emit("transcription-error", { message: "The caption stream encountered an error." });
                    cleanupTranscription(socket.id);
                });

                connection.on("close", () => {
                    const closedUnexpectedly = activeTranscriptions.get(socket.id) === session;
                    cleanupTranscription(socket.id);
                    if (closedUnexpectedly && socket.connected) {
                        socket.emit("transcription-error", { message: "The caption stream was disconnected." });
                    }
                });

                connection.connect();
                await connection.waitForOpen();

                if (abortController.signal.aborted || activeTranscriptions.get(socket.id) !== session) {
                    cleanupTranscription(socket.id);
                    return;
                }

                session.keepAliveInterval = setInterval(() => {
                    if (connection.readyState === 1) {
                        connection.sendKeepAlive({ type: "KeepAlive" });
                    }
                }, 8000);

                socket.emit("transcription-status", { active: true });
            } catch (error) {
                if (!abortController.signal.aborted) {
                    console.error(`Failed to start Deepgram stream for ${socket.id}:`, error);
                }
                cleanupTranscription(socket.id);
                if (!abortController.signal.aborted && socket.connected) {
                    socket.emit("transcription-error", { message: "Could not start live captions." });
                }
            } finally {
                startingTranscriptions.delete(socket.id);
                if (transcriptionAbortControllers.get(socket.id) === abortController) {
                    transcriptionAbortControllers.delete(socket.id);
                }
            }
        });

        socket.on("audio-chunk", (chunk) => {
            const session = activeTranscriptions.get(socket.id);
            const isBinary = Buffer.isBuffer(chunk) || ArrayBuffer.isView(chunk) || chunk instanceof ArrayBuffer;
            const chunkSize = Buffer.isBuffer(chunk) ? chunk.length : chunk?.byteLength;

            if (!session || session.connection.readyState !== 1 || !isBinary || chunkSize > 1024 * 1024) return;
            session.connection.sendMedia(chunk);
        });

        socket.on("stop-transcription", () => {
            cleanupTranscription(socket.id);
        });

        socket.on("generate-call-summary", async () => {
            const roomSession = roomSessions.get(socket.data.roomId);
            if (!roomSession || roomSession.sessionId !== socket.data.sessionId) {
                socket.emit("summary-error", { message: "This meeting session is no longer available." });
                return;
            }

            if (roomSession.summaryId) {
                socket.emit("summary-ready", {
                    sessionId: roomSession.summaryId,
                    accessToken: roomSession.summaryAccessToken,
                });
                return;
            }

            if (!roomSession.summaryPromise) {
                roomSession.summaryPromise = (async () => {
                    await flushTranscription(socket.id);
                    if (!roomSession.transcript.length) {
                        throw new Error("No captions were captured. Turn on live captions during the call before generating a summary.");
                    }
                    if (!process.env.GEMINI_API_KEY) {
                        throw new Error("Set GEMINI_API_KEY in backend/.env and restart the backend to generate summaries.");
                    }

                    const transcriptSnapshot = roomSession.transcript.map((line) => ({ ...line }));
                    const generated = await generateMeetingSummary(transcriptSnapshot);
                    return MeetingSummary.create({
                        sessionId: roomSession.sessionId,
                        accessTokenHash: createHash("sha256")
                            .update(roomSession.summaryAccessToken)
                            .digest("hex"),
                        meetingCode: roomSession.meetingCode,
                        transcript: transcriptSnapshot,
                        summary: generated.summary,
                        keyPoints: generated.keyPoints,
                        actionItems: generated.actionItems,
                    });
                })();
            }

            try {
                const summary = await roomSession.summaryPromise;
                roomSession.summaryId = summary.sessionId;
                socket.emit("summary-ready", {
                    sessionId: summary.sessionId,
                    accessToken: roomSession.summaryAccessToken,
                });
            } catch (error) {
                console.error(`Failed to summarize meeting ${roomSession.sessionId}:`, error);
                const message = error.message?.startsWith("No captions were captured") ||
                    error.message?.startsWith("Set GEMINI_API_KEY") ||
                    error.message?.startsWith("Gemini returned")
                    ? error.message
                    : "Gemini could not generate the summary. Check GEMINI_API_KEY and GEMINI_MODEL in backend/.env.";
                socket.emit("summary-error", {
                    message,
                });
            } finally {
                roomSession.summaryPromise = null;
            }
        });

        socket.on("disconnect", () => {
            void finalizeTranscription(socket.id);
            const roomId = socket.data.roomId;
            if (!roomId || !connections[roomId]) return;

            const remainingConnections = connections[roomId].filter((id) => id !== socket.id);
            remainingConnections.forEach((id) => io.to(id).emit("user-left", socket.id));

            if (remainingConnections.length) {
                connections[roomId] = remainingConnections;
            } else {
                delete connections[roomId];
                delete messages[roomId];
                roomSessions.delete(roomId);
            }
        })


    })


    return io;
}
