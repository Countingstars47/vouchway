function getHealth(_request, response) {
  response.status(200).json({
    status: "ok",
    message: "VouchWay API is running",
  });
}

module.exports = { getHealth };
