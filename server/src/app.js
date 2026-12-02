const express = require("express");
const cors = require("cors");
const getCorsOptions = require("./config/cors");
const notFound = require("./middleware/notFound");
const apiRoutes = require("./routes/api.routes");

const app = express();

app.use(cors(getCorsOptions()));
app.use(express.json());
app.use("/api", apiRoutes);
app.use(notFound);

module.exports = app;
