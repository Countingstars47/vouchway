const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const app = require("./app");
const connectDB = require("./config/db");
const { startAlertScheduler, stopAlertScheduler } = require("./features/jobAlerts/alert.service");
const { closeResumePdfBrowser } = require("./services/resumePdf.service");
const { attachMockInterviewRooms, closeMockInterviewRooms } = require("./features/mock-interviews/room.socket");

const port = process.env.PORT || 5000;
let httpServer;
let isShuttingDown = false;

async function startServer() {
  try {
    await connectDB();
    startAlertScheduler();
    httpServer = app.listen(port, () => {
      console.log(`VouchWay API is running on port ${port}`);
    });
    attachMockInterviewRooms(httpServer); // live mock interview rooms (Socket.io)
  } catch (error) {
    console.error(`VouchWay API startup failed: ${error.message}`);
    process.exitCode = 1;
  }
}

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  stopAlertScheduler();
  console.log(`VouchWay API shutting down (${signal}).`);

  try {
    await closeMockInterviewRooms();
    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await closeResumePdfBrowser();
    await mongoose.disconnect();
  } catch (error) {
    console.error("VouchWay API shutdown failed.", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    process.exitCode = 1;
  }
  process.exit(process.exitCode || 0);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

startServer();
