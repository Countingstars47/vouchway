const mongoose = require("mongoose");

function getHealth(_request, response) {
  response.status(200).json({
    status: "ok",
    message: "VouchWay API is running",
  });
}

function getDatabaseHealth(_request, response) {
  if (mongoose.connection.readyState !== 1) {
    return response.status(503).json({
      status: "error",
      database: "disconnected",
    });
  }

  return response.status(200).json({
    status: "ok",
    database: "connected",
  });
}

module.exports = { getHealth, getDatabaseHealth };
