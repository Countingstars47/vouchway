const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const app = require("./app");
const connectDB = require("./config/db");

const port = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    app.listen(port, () => {
      console.log(`VouchWay API is running on port ${port}`);
    });
  } catch (error) {
    console.error(`VouchWay API startup failed: ${error.message}`);
    process.exitCode = 1;
  }
}

startServer();
