import { useCallback, useEffect, useRef, useState } from 'react'
import io from "socket.io-client";
import { Badge, IconButton, TextField } from '@mui/material';
import { Button } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import styles from "../styles/videoComponent.module.css";
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import LiveCaptions from "../components/LiveCaptions.jsx";
import { useNavigate } from "react-router-dom";
import server from '../environment.js';

const server_url = import.meta.env.VITE_SERVER_URL || server; 

var connections = {};
var peerNegotiationStates = {};

const peerConfigConnections = {
    "iceServers": [
        { "urls": "stun:stun.l.google.com:19302" }
    ]
}

export default function VideoMeetComponent() {
    const navigate = useNavigate();

    var socketRef = useRef();
    let socketIdRef = useRef();
    const summaryTimeoutRef = useRef(null);

    let localVideoref = useRef();

    let [video, setVideo] = useState([]);

    let [audio, setAudio] = useState();

    let [screen, setScreen] = useState(false);

    let [showModal, setModal] = useState(true);
    let [showCaptions, setShowCaptions] = useState(true);
    const showModalRef = useRef(showModal);

    let [screenAvailable, setScreenAvailable] = useState();

    let [messages, setMessages] = useState([])

    let [message, setMessage] = useState("");

    let [newMessages, setNewMessages] = useState(0);

    let [askForUsername, setAskForUsername] = useState(true);

    let [username, setUsername] = useState("");

    const videoRef = useRef([])

    let [videos, setVideos] = useState([])
    const [meetingSocket, setMeetingSocket] = useState(null);
    const [localMediaStream, setLocalMediaStream] = useState(null);
    const [summaryProcessing, setSummaryProcessing] = useState(false);
    const [summaryError, setSummaryError] = useState("");
    const mediaPermissionsRef = useRef({ video: false, audio: false });
    const mediaEnabledRef = useRef({ video: false, audio: false });
    const screenStreamRef = useRef(null);
    const permissionCheckRef = useRef(null);

    const stopLocalCapture = () => {
        try {
            localVideoref.current?.srcObject?.getTracks().forEach((track) => track.stop());
        } catch (error) {
            console.error("Could not stop local meeting media:", error);
        }
        setLocalMediaStream(null);
    };

    const stopMeetingMedia = () => {
        stopLocalCapture();
        Object.values(connections).forEach((connection) => connection.close());
        connections = {};
        peerNegotiationStates = {};
        socketRef.current?.disconnect();
    };

    const leaveMeeting = () => {
        if (summaryTimeoutRef.current) {
            window.clearTimeout(summaryTimeoutRef.current);
            summaryTimeoutRef.current = null;
        }
        stopMeetingMedia();
        navigate("/");
    };

    const requestMeetingSummary = () => {
        if (!meetingSocket?.connected) {
            setSummaryError("Connection to the meeting was lost. You can leave without a summary.");
            setSummaryProcessing(false);
            return;
        }

        setSummaryError("");
        setSummaryProcessing(true);
        meetingSocket.emit("generate-call-summary");
        if (summaryTimeoutRef.current) window.clearTimeout(summaryTimeoutRef.current);
        summaryTimeoutRef.current = window.setTimeout(() => {
            setSummaryProcessing(false);
            setSummaryError("Summary generation timed out. You can retry or leave without a summary.");
        }, 60000);
    };

    const getPermissions = useCallback(async () => {
        const probeMedia = async (constraints) => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia(constraints);
                return stream;
            } catch {
                return null;
            }
        };

        const videoStream = await probeMedia({ video: true });
        const audioStream = await probeMedia({ audio: true });
        const videoAllowed = Boolean(videoStream);
        const audioAllowed = Boolean(audioStream);
        mediaPermissionsRef.current = { video: videoAllowed, audio: audioAllowed };
        mediaEnabledRef.current = { video: videoAllowed, audio: audioAllowed };
        setScreenAvailable(Boolean(navigator.mediaDevices.getDisplayMedia));

        const tracks = [
            ...(videoStream?.getVideoTracks() || []),
            ...(audioStream?.getAudioTracks() || []),
        ];
        const userMediaStream = new MediaStream(tracks);
        window.localStream = userMediaStream;
        setLocalMediaStream(userMediaStream);
        if (localVideoref.current) {
            localVideoref.current.srcObject = userMediaStream;
        }
        return { video: videoAllowed, audio: audioAllowed };
    }, []);

    useEffect(() => {
        const timeoutId = window.setTimeout(() => {
            if (!permissionCheckRef.current) {
                permissionCheckRef.current = getPermissions();
            }
        }, 0);
        return () => window.clearTimeout(timeoutId);
    }, [getPermissions]);

    useEffect(() => {
        const videoElement = localVideoref.current;
        if (videoElement && localMediaStream && videoElement.srcObject !== localMediaStream) {
            videoElement.srcObject = localMediaStream;
        }
    }, [askForUsername, localMediaStream]);

    let getMedia = async () => {
        if (!permissionCheckRef.current) {
            permissionCheckRef.current = getPermissions();
        }
        const permissions = await permissionCheckRef.current;
        setVideo(permissions.video);
        setAudio(permissions.audio);
        connectToSocketServer();

    }

    const updatePeerMedia = (stream) => {
        const tracks = stream?.getTracks() || [];
        Object.entries(connections).forEach(([id, connection]) => {
            if (id === socketIdRef.current || connection.signalingState === "closed") return;

            const senders = connection.getSenders();
            tracks.forEach((track) => {
                const sender = senders.find((item) => item.track?.kind === track.kind);
                if (sender) {
                    sender.replaceTrack(track).catch((error) => {
                        console.error(`Could not replace ${track.kind} track for ${id}:`, error);
                    });
                } else {
                    connection.addTrack(track, stream);
                }
            });

            senders.forEach((sender) => {
                if (sender.track && !tracks.some((track) => track.kind === sender.track.kind)) {
                    const kind = sender.track.kind;
                    sender.replaceTrack(null).catch((error) => {
                        console.error(`Could not remove ${kind} track for ${id}:`, error);
                    });
                }
            });
        });
    };

    let getUserMediaSuccess = (stream) => {
        const previousStream = window.localStream;
        window.localStream = stream;
        previousStream?.getTracks().forEach((track) => track.stop());
        setLocalMediaStream(stream);
        if (localVideoref.current) localVideoref.current.srcObject = stream;
        updatePeerMedia(stream);

        stream.getVideoTracks().forEach((track) => {
            track.onended = () => {
                if (window.localStream === stream) setVideo(false);
            };
        });

    }

    let getUserMedia = (requestedVideo, requestedAudio) => {
        const wantsVideo = Boolean(requestedVideo && mediaPermissionsRef.current.video);
        const wantsAudio = Boolean(requestedAudio && mediaPermissionsRef.current.audio);
        if (wantsVideo || wantsAudio) {
            navigator.mediaDevices.getUserMedia({ video: wantsVideo, audio: wantsAudio })
                .then(getUserMediaSuccess)
                .catch((error) => console.error("Could not capture meeting media:", error))
        } else {
            getUserMediaSuccess(new MediaStream());
        }
    }

    useEffect(() => {
        showModalRef.current = showModal;
    }, [showModal]);




    let getDislayMediaSuccess = (stream) => {
        const previousStream = window.localStream;
        screenStreamRef.current = stream;
        window.localStream = stream;
        previousStream?.getTracks().forEach((track) => track.stop());
        setLocalMediaStream(stream);
        if (localVideoref.current) localVideoref.current.srcObject = stream;
        updatePeerMedia(stream);
        stream.getVideoTracks().forEach((track) => {
            track.onended = () => {
                if (screenStreamRef.current !== stream) return;
                screenStreamRef.current = null;
                setScreen(false);
                getUserMedia(mediaEnabledRef.current.video, mediaEnabledRef.current.audio);
            };
        });
    }

    let gotMessageFromServer = (fromId, message) => {
        let signal;
        try {
            signal = JSON.parse(message);
        } catch (error) {
            console.error("Could not parse a WebRTC signal:", error);
            return;
        }
        const connection = connections[fromId];
        const negotiation = peerNegotiationStates[fromId];

        if (fromId !== socketIdRef.current && connection && negotiation) {
            if (signal.sdp) {
                const readyForOffer = !negotiation.makingOffer &&
                    (connection.signalingState === "stable" || negotiation.isSettingRemoteAnswerPending);
                const offerCollision = signal.sdp.type === "offer" && !readyForOffer;
                negotiation.ignoreOffer = !negotiation.polite && offerCollision;
                if (negotiation.ignoreOffer) return;

                negotiation.isSettingRemoteAnswerPending = signal.sdp.type === "answer";
                connection.setRemoteDescription(new RTCSessionDescription(signal.sdp))
                    .then(async () => {
                        negotiation.isSettingRemoteAnswerPending = false;
                        if (signal.sdp.type === "offer") {
                            await connection.setLocalDescription();
                            socketRef.current?.emit(
                                "signal",
                                fromId,
                                JSON.stringify({ sdp: connection.localDescription })
                            );
                        }
                        for (const candidate of negotiation.pendingCandidates.splice(0)) {
                            await connection.addIceCandidate(candidate);
                        }
                    })
                    .catch((error) => console.error(`Could not apply WebRTC signal from ${fromId}:`, error));
            }

            if (signal.ice) {
                const candidate = new RTCIceCandidate(signal.ice);
                if (!connection.remoteDescription) {
                    negotiation.pendingCandidates.push(candidate);
                } else {
                    connection.addIceCandidate(candidate).catch((error) => {
                        if (!negotiation.ignoreOffer) {
                            console.error(`Could not apply ICE candidate from ${fromId}:`, error);
                        }
                    });
                }
            }
        }
    }




    let connectToSocketServer = () => {
        const token = localStorage.getItem("token");
        socketRef.current = io.connect(server_url, {
            secure: window.location.protocol === "https:",
            auth: token ? { token } : {},
        })
        setMeetingSocket(socketRef.current);

        socketRef.current.on('signal', gotMessageFromServer)
        socketRef.current.on("summary-ready", ({ sessionId, accessToken }) => {
            if (!sessionId) {
                setSummaryProcessing(false);
                setSummaryError("The server returned an invalid summary link.");
                return;
            }
            if (summaryTimeoutRef.current) {
                window.clearTimeout(summaryTimeoutRef.current);
                summaryTimeoutRef.current = null;
            }
            if (typeof accessToken === "string" && accessToken) {
                sessionStorage.setItem(`summaryAccessToken:${sessionId}`, accessToken);
            }
            stopMeetingMedia();
            navigate(`/summary/${sessionId}`);
        });
        socketRef.current.on("summary-error", ({ message: errorMessage }) => {
            if (summaryTimeoutRef.current) {
                window.clearTimeout(summaryTimeoutRef.current);
                summaryTimeoutRef.current = null;
            }
            setSummaryProcessing(false);
            setSummaryError(errorMessage || "Could not generate the meeting summary.");
        });

        socketRef.current.on('connect', () => {
            socketRef.current.emit('join-call', window.location.href, username)
            socketIdRef.current = socketRef.current.id

            socketRef.current.on('chat-message', addMessage)

            socketRef.current.on('user-left', (id) => {
                connections[id]?.close();
                delete connections[id];
                delete peerNegotiationStates[id];
                setVideos((currentVideos) => {
                    const updatedVideos = currentVideos.filter((video) => video.socketId !== id);
                    videoRef.current = updatedVideos;
                    return updatedVideos;
                });
            })

            socketRef.current.on('user-joined', (id, clients) => {
                clients.forEach((socketListId) => {
                    if (socketListId === socketIdRef.current || connections[socketListId]) return;

                    const connection = new RTCPeerConnection(peerConfigConnections);
                    connections[socketListId] = connection;
                    const negotiation = {
                        makingOffer: false,
                        ignoreOffer: false,
                        isSettingRemoteAnswerPending: false,
                        pendingCandidates: [],
                        polite: socketIdRef.current > socketListId,
                    };
                    peerNegotiationStates[socketListId] = negotiation;
                    connection.onicecandidate = function (event) {
                        if (event.candidate != null) {
                            socketRef.current?.emit('signal', socketListId, JSON.stringify({ 'ice': event.candidate }))
                        }
                    }
                    connection.ontrack = (event) => {
                        const stream = event.streams[0] || new MediaStream([event.track]);
                        setVideos((currentVideos) => {
                            const existing = currentVideos.find((video) => video.socketId === socketListId);
                            const updatedVideos = existing
                                ? currentVideos.map((video) =>
                                    video.socketId === socketListId ? { ...video, stream } : video
                                )
                                : [...currentVideos, { socketId: socketListId, stream }];
                            videoRef.current = updatedVideos;
                            return updatedVideos;
                        });
                    };
                    connection.onnegotiationneeded = async () => {
                        try {
                            negotiation.makingOffer = true;
                            await connection.setLocalDescription();
                            socketRef.current?.emit(
                                "signal",
                                socketListId,
                                JSON.stringify({ sdp: connection.localDescription })
                            );
                        } catch (error) {
                            console.error(`Could not negotiate WebRTC connection with ${socketListId}:`, error);
                        } finally {
                            negotiation.makingOffer = false;
                        }
                    };
                    updatePeerMedia(window.localStream);
                })
            })
        })
    }

    let handleVideo = () => {
        const nextVideo = !video;
        setVideo(nextVideo);
        mediaEnabledRef.current = { ...mediaEnabledRef.current, video: nextVideo };
        getUserMedia(nextVideo, audio);
    }
    let handleAudio = () => {
        const nextAudio = !audio;
        setAudio(nextAudio);
        mediaEnabledRef.current = { ...mediaEnabledRef.current, audio: nextAudio };
        getUserMedia(video, nextAudio);
    }

    let handleScreen = async () => {
        if (screen) {
            screenStreamRef.current?.getTracks().forEach((track) => track.stop());
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            setScreen(true);
            getDislayMediaSuccess(stream);
        } catch (error) {
            console.error("Could not share the screen:", error);
            setScreen(false);
        }
    }

    let handleEndCall = () => {
        requestMeetingSummary();
    }

    const addMessage = (data, sender, socketIdSender) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender: sender, data: data }
        ]);
        if (socketIdSender !== socketIdRef.current && !showModalRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    };



    let sendMessage = () => {
        socketRef.current.emit('chat-message', message, username)
        setMessage("");

        // this.setState({ message: "", sender: username })
    }

    
    let connect = () => {
        setAskForUsername(false);
        getMedia();
    }


    return (
        <div>

            {askForUsername === true ?

                <div className={styles.lobby}>
                    <h2>Enter into Lobby </h2>
                    <div className={styles.lobbyControls}>
                        <TextField
                            id="outlined-basic"
                            label="Username"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            variant="outlined"
                        />
                        <Button variant="contained" onClick={connect}>Connect</Button>
                    </div>
                    <div className={styles.lobbyVideo}>
                        <video ref={localVideoref} autoPlay muted></video>
                    </div>
                </div> :


                <div className={`${styles.meetVideoContainer} ${(showModal || showCaptions) ? styles.withSidebar : ""}`}>

                    {(showModal || showCaptions) && (
                        <div className={styles.meetingSidebar}>
                            {showCaptions && (
                                <LiveCaptions socket={meetingSocket} localStream={localMediaStream} />
                            )}
                            {showModal && (
                                <div className={styles.chatRoom}>
                                    <div className={styles.chatContainer}>
                                        <h1>Chat</h1>
                                        <div className={styles.chattingDisplay}>
                                            {messages.length !== 0 ? messages.map((item, index) => (
                                                <div style={{ marginBottom: "20px" }} key={index}>
                                                    <p style={{ fontWeight: "bold" }}>{item.sender}</p>
                                                    <p>{item.data}</p>
                                                </div>
                                            )) : <p>No Messages Yet</p>}
                                        </div>
                                        <div className={styles.chattingArea}>
                                            <TextField
                                                value={message}
                                                onChange={(e) => setMessage(e.target.value)}
                                                id="outlined-basic"
                                                label="Enter Your chat"
                                                variant="outlined"
                                            />
                                            <Button variant='contained' onClick={sendMessage}>Send</Button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}


                    <div className={styles.buttonContainers}>
                        <IconButton onClick={handleVideo} style={{ color: "white" }}>
                            {(video === true) ? <VideocamIcon /> : <VideocamOffIcon />}
                        </IconButton>
                        <IconButton
                            onClick={handleEndCall}
                            style={{ color: "red" }}
                            aria-label="End call and generate summary"
                            title="End call and generate summary"
                        >
                            <CallEndIcon  />
                        </IconButton>
                        <IconButton onClick={handleAudio} style={{ color: "white" }}>
                            {audio === true ? <MicIcon /> : <MicOffIcon />}
                        </IconButton>

                        {screenAvailable === true ?
                            <IconButton onClick={handleScreen} style={{ color: "white" }}>
                                {screen === true ? <ScreenShareIcon /> : <StopScreenShareIcon />}
                            </IconButton> : <></>}

                        <Badge badgeContent={newMessages} max={999} color='orange'>
                            <IconButton
                                onClick={() => {
                                    if (!showModal) setNewMessages(0);
                                    setModal(!showModal);
                                }}
                                style={{ color: "white" }}
                                aria-label={showModal ? "Turn chat off" : "Turn chat on"}
                                title={showModal ? "Turn chat off" : "Turn chat on"}
                                aria-pressed={showModal}
                            >
                                <ChatIcon />
                            </IconButton>
                        </Badge>
                        <IconButton
                            onClick={() => setShowCaptions((visible) => !visible)}
                            style={{ color: "white" }}
                            aria-label={showCaptions ? "Turn captions off" : "Turn captions on"}
                            title={showCaptions ? "Turn captions off" : "Turn captions on"}
                            aria-pressed={showCaptions}
                        >
                            <span className={styles.captionControlLabel}>CC</span>
                        </IconButton>

                    </div>


                    <video className={styles.meetUserVideo} ref={localVideoref} autoPlay muted></video>

                    {(summaryProcessing || summaryError) && (
                        <div className={styles.summaryOverlay} role={summaryError ? "alert" : "status"}>
                            <h2>{summaryProcessing ? "Creating your meeting summary…" : "Summary unavailable"}</h2>
                            <p>
                                {summaryProcessing
                                    ? "Gemini is preparing the summary and action items from the captions."
                                    : summaryError}
                            </p>
                            <div>
                                {summaryError && (
                                    <Button onClick={requestMeetingSummary} variant="contained">
                                        Retry
                                    </Button>
                                )}
                                <Button onClick={leaveMeeting} variant={summaryError ? "outlined" : "text"}>
                                    Leave without summary
                                </Button>
                            </div>
                        </div>
                    )}

                    <div className={styles.conferenceView}>
                        {videos.map((video) => (
                            <div key={video.socketId}>
                                <video

                                    data-socket={video.socketId}
                                    ref={ref => {
                                        if (ref && video.stream) {
                                            ref.srcObject = video.stream;
                                        }
                                    }}
                                    autoPlay
                                >
                                </video>
                            </div>

                        ))}

                    </div>

                </div>

            }

        </div>
    )
}