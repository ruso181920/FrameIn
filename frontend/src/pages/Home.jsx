import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import "../App.css";
import { Button, TextField } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import { AuthContext } from '../contexts/AuthContext.jsx';

function HomeComponent() {
    let navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState("");
    const [backgroundImage, setBackgroundImage] = useState(
        "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1600&q=85"
    );

    useEffect(() => {
        const loadRandomImage = async () => {
            try {
                const page = Math.floor(Math.random() * 5) + 1;
                const response = await fetch(
                    `https://unsplash.com/napi/search/photos?query=video%20meeting&per_page=20&page=${page}&orientation=landscape`
                );
                if (!response.ok) return;
                const data = await response.json();
                if (data.results?.length) {
                    const photo = data.results[Math.floor(Math.random() * data.results.length)];
                    setBackgroundImage(`${photo.urls.raw}&w=1600&q=85&fit=crop`);
                }
            } catch {
                // Keep the fallback image.
            }
        };
        loadRandomImage();
    }, []);

    const {addToUserHistory} = useContext(AuthContext);
    let handleJoinVideoCall = async () => {
        if (!meetingCode.trim()) return;
        await addToUserHistory(meetingCode)
        navigate(`/${meetingCode}`)
    }

    return (
        <div className="homePage">
            <div className="navBar">
                <div className="homeBrand">
                    <h2><i>FrameIn</i></h2>
                </div>
                <div className="homeActions">
                    <Button className="historyButton" startIcon={<RestoreIcon />} onClick={() => navigate("/history")}>
                        History
                    </Button>
                    <Button className="logoutButton" variant="contained" onClick={() => {
                        localStorage.removeItem("token")
                        navigate("/auth")
                    }}>
                        Logout
                    </Button>
                </div>
            </div>

            <div className="meetContainer">
                <div className="leftPanel">
                    <div className="joinCard">
                        <span className="joinEyebrow">Your meeting room</span>
                        <h1>Start the journey</h1>
                        <p>Enter a meeting code and bring everyone into the frame.</p>
                        <div className="joinControls">
                            <TextField
                                value={meetingCode}
                                onChange={e => setMeetingCode(e.target.value)}
                                label="Meeting Code"
                                variant="outlined"
                                fullWidth
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") handleJoinVideoCall();
                                }}
                            />
                            <Button
                                onClick={handleJoinVideoCall}
                                variant="contained"
                                disabled={!meetingCode.trim()}
                            >
                                Join
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="rightPanel">
                    <img
                        src={backgroundImage}
                        alt="Friends connecting over a video call"
                    />
                </div>
            </div>
        </div>
    )
}


export default HomeComponent