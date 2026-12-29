import httpStatus from "http-status";
import { User } from "../models/users.model.js";
import bcrypt from "bcrypt"
import crypto from "crypto"
import { Meeting } from "../models/meeting.model.js";
import { MeetingSummary } from "../models/meetingSummary.model.js";
const login = async (req, res) => {

    const { username, password } = req.body || {};

    if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Username and password are required." })
    }

    try {
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "User Not Found" })
        }


        let isPasswordCorrect = await bcrypt.compare(password, user.password)

        if (isPasswordCorrect) {
            let token = crypto.randomBytes(20).toString("hex");

            user.token = token;
            await user.save();
            return res.status(httpStatus.OK).json({ token: token })
        } else {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid Username or password" })
        }

    } catch (e) {
        console.error("Could not log in:", e);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not log in." })
    }
}


const register = async (req, res) => {
    const { name, username, password } = req.body || {};

    if (
        typeof name !== "string" || !name.trim() ||
        typeof username !== "string" || !username.trim() ||
        typeof password !== "string" || !password
    ) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "Name, username, and password are required.",
        });
    }

    try {
        const normalizedUsername = username.trim();
        const existingUser = await User.findOne({ username: normalizedUsername });
        if (existingUser) {
            return res.status(httpStatus.CONFLICT).json({ message: "Username is already in use." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name: name.trim(),
            username: normalizedUsername,
            password: hashedPassword
        });

        await newUser.save();

        return res.status(httpStatus.CREATED).json({ message: "User registered." })

    } catch (error) {
        if (error?.code === 11000) {
            return res.status(httpStatus.CONFLICT).json({ message: "Username is already in use." });
        }
        console.error("Could not register user:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not register user." });
    }

}


const getUserHistory = async (req, res) => {
    try {
        const meetings = await Meeting.find({ user_id: req.user.username }).sort({ date: -1 });
        const meetingCodes = [...new Set(meetings.map((meeting) => meeting.meetingCode))];
        const summaries = meetingCodes.length
            ? await MeetingSummary.find({ meetingCode: { $in: meetingCodes } })
                .sort({ createdAt: -1 })
                .select("meetingCode sessionId")
            : [];
        const summaryByMeetingCode = new Map();
        summaries.forEach((summary) => {
            if (!summaryByMeetingCode.has(summary.meetingCode)) {
                summaryByMeetingCode.set(summary.meetingCode, summary.sessionId);
            }
        });

        return res.json(meetings.map((meeting) => ({
            ...meeting.toObject(),
            summarySessionId: summaryByMeetingCode.get(meeting.meetingCode) || null,
        })));
    } catch (error) {
        console.error("Could not retrieve meeting history:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not retrieve meeting history." });
    }
}

const addToHistory = async (req, res) => {
    const { meeting_code } = req.body || {};
    if (typeof meeting_code !== "string" || !meeting_code.trim() || meeting_code.trim().length > 128) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "A valid meeting code is required." });
    }

    try {
        const newMeeting = new Meeting({
            user_id: req.user.username,
            meetingCode: meeting_code.trim()
        })

        await newMeeting.save();

        return res.status(httpStatus.CREATED).json({ message: "Added code to history." })
    } catch (error) {
        console.error("Could not add meeting to history:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not add meeting to history." })
    }
}

const deleteHistoryEntry = async (req, res) => {
    try {
        const deletedMeeting = await Meeting.findOneAndDelete({
            _id: req.params.meetingId,
            user_id: req.user.username,
        });

        if (!deletedMeeting) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "Meeting history entry not found." });
        }

        return res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
        console.error("Could not delete meeting history entry:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not delete meeting history entry." });
    }
}

const validateToken = (req, res) => {
    return res.status(httpStatus.OK).json({
        valid: true,
        username: req.user.username,
        name: req.user.name
    });
}


export { login, register, getUserHistory, addToHistory, deleteHistoryEntry, validateToken }