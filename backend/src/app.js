import dotenv from "dotenv";

if (process.env.NODE_ENV !== "production") {
   dotenv.config();
}

import express from "express";
import {createServer} from "node:http";
import mongoose from "mongoose";
import cors from "cors";
import { connectToSocket } from "./controllers/socketManager.js";
import userRoutes from "./routes/users.routes.js";
import meetingRoutes from "./routes/meetings.routes.js";
const app=express();
const server=createServer(app);
const frontendOrigins = (process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN || "http://localhost:5173")
   .split(",")
   .map((origin) => origin.trim())
   .filter(Boolean);
connectToSocket(server, frontendOrigins);

app.set("port",(process.env.PORT || 3000));
app.use(cors({ origin: frontendOrigins, credentials: false }));
app.use(express.json({limit:"40kb"}));
app.use(express.urlencoded({limit:"40kb",extended:true}));
app.use("/api/v1/users",userRoutes);
app.use("/api/v1/meetings",meetingRoutes);



const start=async () => {
    const mongoUri=process.env.MONGODB_URI;
    if (!mongoUri) {
        throw new Error("MONGODB_URI environment variable is required");
    }

    await mongoose.connect(mongoUri);
    console.log("connected to database");
    server.listen(app.get("port"),()=> {
        console.log(`listening on ${app.get("port")}`)
    });
}

start().catch((error) => {
    console.error("Backend startup failed:", error);
    process.exitCode=1;
});
