import {Router} from "express";
import { login, register, getUserHistory, addToHistory, deleteHistoryEntry, validateToken } from "../controllers/user.controller.js";
import { authenticateToken } from "../middleware/auth.middleware.js";
const router=Router();

router.route("/login").post(login);
router.route("/register").post(register);
router.route("/validate_token").get(authenticateToken, validateToken);
router.route("/add_to_activity").post(authenticateToken, addToHistory);
router.route("/get_all_activity").get(authenticateToken, getUserHistory);
router.route("/activity/:meetingId").delete(authenticateToken, deleteHistoryEntry);

export default router;