const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const getCorsOptions = require("./config/cors");
const notFound = require("./middleware/notFound");
const apiRoutes = require("./routes/api.routes");

const app = express();

app.use(cors(getCorsOptions()));
app.use(express.json());
app.use("/api", apiRoutes);

// Live site: serve the built React app (client/dist) from the same server.
const clientDist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(path.join(clientDist, "index.html"))) {
  app.use(express.static(clientDist));
  app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api")) return next();
    response.sendFile(path.join(clientDist, "index.html"));
  });
}

app.use(notFound);

module.exports = app;
