import { Router } from "express";
import { getMeetingSummary } from "../controllers/meetingSummary.controller.js";
import { authenticateSummaryAccess } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/summaries/:sessionId", authenticateSummaryAccess, getMeetingSummary);

export default router;
