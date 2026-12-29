import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import CssBaseline from '@mui/material/CssBaseline';
import TextField from '@mui/material/TextField';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { AuthContext } from '../contexts/AuthContext.jsx';
import { Snackbar } from '@mui/material';
import { useContext, useEffect, useState } from 'react';

const defaultTheme = createTheme();
const fallbackAuthImages = [
    "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1600&q=85",
    "https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1600&q=85",
    "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1600&q=85",
];

export default function Authentication() {

    const [backgroundImage, setBackgroundImage] = useState(
        fallbackAuthImages[1]
    );
    useEffect(() => {
        const loadRandomImage = async () => {
            try {
                const page = Math.floor(Math.random() * 5) + 1;
                const response = await fetch(
                    `https://unsplash.com/napi/search/photos?query=video%20call&per_page=20&page=${page}&orientation=landscape`
                );
                if (!response.ok) return;
                const data = await response.json();
                if (data.results?.length) {
                    const photo = data.results[Math.floor(Math.random() * data.results.length)];
                    setBackgroundImage(`${photo.urls.raw}&w=1600&q=85&fit=crop`);
                }
            } catch {
                // Keep the curated fallback image.
            }
        };
        loadRandomImage();
    }, []);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [formState, setFormState] =useState(0);
    const [open, setOpen] =useState(false);
    const { handleRegister, handleLogin } = useContext(AuthContext);

    let handleAuth = async () => {
        try {
            if (formState === 0) {
                await handleLogin(username, password);
            }
            if (formState === 1) {
                const result = await handleRegister(name, username, password);
                setUsername("");
                setMessage(result);
                setOpen(true);
                setError("")
                setFormState(0)
                setPassword("")
            }
        } catch (err) {
            setError(err.response?.data?.message || err.message || "Authentication failed");
        }
    }


    return (
        <ThemeProvider theme={defaultTheme}>
            <Box
                component="main"
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    flexDirection: { xs: 'column', md: 'row' },
                }}
            >
                <CssBaseline />
                <Box
                    aria-hidden="true"
                    sx={{
                        position: 'relative',
                        overflow: 'hidden',
                        flex: { md: '1 1 58%' },
                        minHeight: { xs: '30vh', md: '100vh' },
                        backgroundColor: '#171717',
                    }}
                >
                    <Box
                        component="img"
                        alt="People connecting through video"
                        src={backgroundImage}
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                        }}
                    />
                </Box>
                <Paper
                    elevation={6}
                    square
                    sx={{
                        width: { xs: '100%', md: '42%' },
                        minHeight: { xs: '70vh', md: '100vh' },
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxSizing: 'border-box',
                        p: { xs: 2, sm: 4 },
                    }}
                >
                    <Box
                        sx={{
                            width: '100%',
                            maxWidth: 420,
                            my: { xs: 2, md: 4 },
                            mx: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                        }}
                    >
                        <Avatar sx={{ m: 1, bgcolor: 'secondary.main' }}>
                            <LockOutlinedIcon />
                        </Avatar>


                        <div>
                            <Button variant={formState === 0 ? "contained" : ""} onClick={() => { setFormState(0) }}>
                                Sign In
                            </Button>
                            <Button variant={formState === 1 ? "contained" : ""} onClick={() => { setFormState(1) }}>
                                Sign Up
                            </Button>
                        </div>

                        <Box component="form" noValidate sx={{ mt: 1 }}>
                            {formState === 1 ? <TextField
                                margin="normal"
                                required
                                fullWidth
                                id="full-name"
                                label="Full Name"
                                name="name"
                                value={name}
                                autoFocus
                                onChange={(e) => setName(e.target.value)}
                            /> : <></>}

                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                id="username"
                                label="Username"
                                name="username"
                                value={username}
                                autoFocus={formState === 0}
                                onChange={(e) => setUsername(e.target.value)}

                            />
                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                name="password"
                                label="Password"
                                value={password}
                                type="password"
                                onChange={(e) => setPassword(e.target.value)}

                                id="password"
                            />

                            <p style={{ color: "red" }}>{error}</p>

                            <Button
                                type="button"
                                fullWidth
                                variant="contained"
                                sx={{ mt: 3, mb: 2 }}
                                onClick={handleAuth}
                            >
                                {formState === 0 ? "Login " : "Register"}
                            </Button>

                        </Box>
                    </Box>
                </Paper>
            </Box>

            <Snackbar

                open={open}
                autoHideDuration={2000}
                onClose={() => setOpen(false)}
                message={message}
            />

        </ThemeProvider>
    );
}