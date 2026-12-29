import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Card, CardContent } from "@mui/material";
import "../App.css";

const serverUrl = import.meta.env.VITE_SERVER_URL || "http://localhost:3000";

export default function MeetingSummary() {
    const { sessionId } = useParams();
    const navigate = useNavigate();
    const [summary, setSummary] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let isMounted = true;
        const accessToken = sessionStorage.getItem(`summaryAccessToken:${sessionId}`) ||
            localStorage.getItem("token");
        axios.get(`${serverUrl}/api/v1/meetings/summaries/${encodeURIComponent(sessionId)}`, {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        })
            .then((response) => {
                if (isMounted) setSummary(response.data);
            })
            .catch((requestError) => {
                if (isMounted) {
                    setError(
                        requestError.response?.data?.message ||
                        "Could not load this meeting summary."
                    );
                }
            });

        return () => {
            isMounted = false;
        };
    }, [sessionId]);

    const backPath = localStorage.getItem("token") ? "/history" : "/";

    return (
        <main className="summaryPage">
            <Button className="summaryBackButton" onClick={() => navigate(backPath)}>
                Back
            </Button>
            {error ? (
                <div className="summaryMessage" role="alert">{error}</div>
            ) : !summary ? (
                <div className="summaryMessage" role="status">Loading your meeting summary…</div>
            ) : (
                <div className="summaryContent">
                    <span className="summaryEyebrow">FrameIn meeting notes</span>
                    <h1>Meeting summary</h1>
                    <p className="summaryMeetingCode">Meeting code: {summary.meetingCode}</p>

                    <Card className="summaryCard">
                        <CardContent>
                            <h2>Overview</h2>
                            <p>{summary.summary}</p>
                        </CardContent>
                    </Card>

                    <Card className="summaryCard">
                        <CardContent>
                            <h2>Key points</h2>
                            {summary.keyPoints?.length ? (
                                <ul className="summaryList">
                                    {summary.keyPoints.map((point, index) => <li key={index}>{point}</li>)}
                                </ul>
                            ) : <p>No key points were identified.</p>}
                        </CardContent>
                    </Card>

                    <Card className="summaryCard">
                        <CardContent>
                            <h2>Action items</h2>
                            {summary.actionItems?.length ? (
                                <ul className="actionItemList">
                                    {summary.actionItems.map((item, index) => (
                                        <li key={`${item.task}-${index}`}>
                                            <strong>{item.task}</strong>
                                            <span>Owner: {item.owner}</span>
                                            <span>Due: {item.dueDate}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p>No action items were identified.</p>}
                        </CardContent>
                    </Card>
                </div>
            )}
        </main>
    );
}
