function getCorsOptions() {
  return {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  };
}

module.exports = getCorsOptions;
