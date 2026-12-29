import mongoose, { Schema } from "mongoose";

const meetingSummarySchema = new Schema({
    sessionId: { type: String, required: true, unique: true, index: true },
    accessTokenHash: { type: String, required: true, index: true, select: false },
    meetingCode: { type: String, required: true, index: true },
    summary: { type: String, required: true },
    keyPoints: { type: [String], default: [] },
    actionItems: {
        type: [{
            task: { type: String, required: true },
            owner: { type: String, default: "Unassigned" },
            dueDate: { type: String, default: "Not specified" },
        }],
        default: [],
    },
    transcript: {
        type: [{
            speakerName: { type: String, required: true },
            text: { type: String, required: true },
            timestamp: { type: Date, required: true },
        }],
        required: true,
    },
}, { timestamps: true });

const MeetingSummary = mongoose.model("MeetingSummary", meetingSummarySchema);
export { MeetingSummary };
