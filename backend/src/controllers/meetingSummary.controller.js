import httpStatus from "http-status";
import { MeetingSummary } from "../models/meetingSummary.model.js";

export const getMeetingSummary = async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { sessionId } = req.params;

    if (!/^[\da-f-]{36}$/i.test(sessionId)) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Invalid summary id." });
    }

    try {
        const summary = await MeetingSummary.findOne({ sessionId }).select("-transcript");
        if (!summary) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "Meeting summary not found." });
        }

        return res.status(httpStatus.OK).json(summary);
    } catch (error) {
        console.error("Could not retrieve meeting summary:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
            message: "Could not retrieve the meeting summary.",
        });
    }
};
