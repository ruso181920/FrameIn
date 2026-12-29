import axios from "axios";
import httpStatus from "http-status";
import { useCallback, useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "./AuthContextValue.js";
import server from "../environment.js";

export { AuthContext };

const client = axios.create({
    baseURL: import.meta.env.VITE_API_URL || `${server}/api/v1/users` 
})

client.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});


export const AuthProvider = ({ children }) => {
    const authContext = useContext(AuthContext);
    const [userData, setUserData] = useState(authContext);
    const router = useNavigate();

    const handleRegister = async (name, username, password) => {
        const request = await client.post("/register", {
            name: name,
            username: username,
            password: password
        })

        if (request.status === httpStatus.CREATED) {
            return request.data.message;
        }
    }

    const handleLogin = async (username, password) => {
        const request = await client.post("/login", {
            username: username,
            password: password
        });

        if (request.status === httpStatus.OK) {
            localStorage.setItem("token", request.data.token);
            router("/home")
        }
    }

    const getHistoryOfUser = useCallback(async () => {
        const request = await client.get("/get_all_activity");
        return Array.isArray(request.data) ? request.data : [];
    }, [])

    const deleteHistoryEntry = useCallback(async (meetingId) => {
        await client.delete(`/activity/${encodeURIComponent(meetingId)}`);
    }, [])

    const addToUserHistory = useCallback(async (meetingCode) => {
        await client.post("/add_to_activity", {
            meeting_code: meetingCode
        });
    }, [])


    const data = {
        userData,
        setUserData,
        handleRegister,
        handleLogin,
        getHistoryOfUser,
        deleteHistoryEntry,
        addToUserHistory
    }

    return (
        <AuthContext.Provider value={data}>
            {children}
        </AuthContext.Provider>
    )

}