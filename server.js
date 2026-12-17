// src/app.js
import express from "express";
import cors from "cors";
import { mockAuth } from "./middlewares/mockAuth.js";

const app = express();

app.use(cors());
app.use(express.json());
app.use(mockAuth);

// Health check untuk memastikan koneksi jaringan lokal aman
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "FoodDrone Backend API",
    timestamp: new Date().toISOString(),
  });
});

export default app;
