function fail(response, status, message) {
  return response.status(status).json({ status: "error", message });
}

// Runs a handler and turns unexpected errors into a plain JSON answer.
const handle = (fn) => async (request, response) => {
  try {
    await fn(request, response);
  } catch (error) {
    if (error.name === "ValidationError") {
      return fail(response, 400, Object.values(error.errors)[0].message);
    }
    if (error.name === "CastError") return fail(response, 400, "Invalid id.");
    console.error(error);
    return fail(response, 500, "Something went wrong.");
  }
};

module.exports = { fail, handle };
