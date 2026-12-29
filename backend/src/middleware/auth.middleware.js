import httpStatus from "http-status";
import { createHash } from "node:crypto";
import { User } from "../models/users.model.js";
import { MeetingSummary } from "../models/meetingSummary.model.js";

export const authenticateToken = async (req, res, next) => {
    const authorization = req.headers.authorization;
    const bearerToken = authorization?.startsWith("Bearer ")
        ? authorization.slice(7).trim()
        : null;
    const token = bearerToken;

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token is required" });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid or expired token" });
        }

        req.user = user;
        next();
    } catch (error) {
        console.error("Could not validate authentication token:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Token validation failed" });
    }
};

export const authenticateSummaryAccess = async (req, res, next) => {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith("Bearer ")
        ? authorization.slice(7).trim()
        : "";

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Summary access token is required." });
    }
    if (token.length > 128) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid summary access token." });
    }

    try {
        const user = await User.findOne({ token }).select("_id username");
        if (user) {
            req.user = user;
            return next();
        }

        const accessTokenHash = createHash("sha256").update(token).digest("hex");
        const summary = await MeetingSummary.findOne({
            sessionId: req.params.sessionId,
            accessTokenHash,
        }).select("_id");

        if (!summary) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid summary access token." });
        }

        return next();
    } catch (error) {
        console.error("Could not validate summary access:", error);
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not validate summary access." });
    }
};
