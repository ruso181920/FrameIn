import  { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../contexts/AuthContext.jsx'
import { useNavigate } from 'react-router-dom';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import HomeIcon from '@mui/icons-material/Home';
import "../App.css";

import { Button, IconButton } from '@mui/material';
export default function History() {

    const { getHistoryOfUser, deleteHistoryEntry } = useContext(AuthContext);
    const [meetings, setMeetings] = useState([])
    const [error, setError] = useState("");
    const [deletingId, setDeletingId] = useState("");

    const routeTo = useNavigate();

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const history = await getHistoryOfUser();
                setMeetings(history);
            } catch (requestError) {
                setError(requestError.response?.data?.message || "Could not load meeting history.");
            }
        }

        fetchHistory();
    }, [getHistoryOfUser])

    const handleDelete = async (meeting) => {
        if (!meeting._id || !window.confirm("Delete this meeting from your history?")) return;

        setDeletingId(meeting._id);
        setError("");
        try {
            await deleteHistoryEntry(meeting._id);
            setMeetings((currentMeetings) =>
                currentMeetings.filter((item) => item._id !== meeting._id)
            );
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not delete this meeting.");
        } finally {
            setDeletingId("");
        }
    };

    let formatDate = (dateString) => {

        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0")
        const year = date.getFullYear();

        return `${day}/${month}/${year}`

    }

    return (
        <div className="historyPage">
            <div className="historyHeader">
                <IconButton
                    className="historyHomeButton"
                    onClick={() => routeTo("/home")}
                    aria-label="Back to home"
                >
                    <HomeIcon />
                </IconButton>
                <h1>Meeting history</h1>
            </div>
            {error && <p className="historyError" role="alert">{error}</p>}
            {meetings.length !== 0 ? (
                <div className="historyGrid">
                    {meetings.map((meeting, index) => (
                        <Card className="historyCard" key={meeting._id || index} variant="outlined">
                            <CardContent className="historyCardContent">
                                <Typography sx={{ fontSize: 12, color: "#6c63ff", fontWeight: 800, textTransform: "uppercase" }}>
                                    Meeting code
                                </Typography>
                                <Typography sx={{ mt: 0.5, mb: 1.5, color: "#101735", fontWeight: 800, fontSize: 20 }}>
                                    {meeting.meetingCode}
                                </Typography>
                                <Typography sx={{ color: "#7b8095", fontSize: 14 }}>
                                    {formatDate(meeting.date)}
                                </Typography>
                                {meeting.summarySessionId && (
                                    <Button
                                        sx={{ mt: 1.5, textTransform: "none", color: "#6c63ff", fontWeight: 700 }}
                                        onClick={() => routeTo(`/summary/${meeting.summarySessionId}`)}
                                    >
                                        View summary
                                    </Button>
                                )}
                                <Button
                                    className="historyDeleteButton"
                                    aria-label={`Delete meeting ${meeting.meetingCode} from history`}
                                    title="Delete from history"
                                    disabled={!meeting._id || deletingId === meeting._id}
                                    onClick={() => handleDelete(meeting)}
                                >
                                    Delete
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : (
                <div className="historyEmpty">
                    <h2>No meetings yet</h2>
                    <p>Your joined meeting codes will appear here.</p>
                </div>
            )}
        </div>
    )
}