const mongoose = require("mongoose");

let connectionPromise;

function redactMongoUris(message) {
  return message.replace(
    /mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi,
    "[MongoDB URI redacted]",
  );
}

function getServerDiagnostics(servers) {
  const entries =
    servers instanceof Map
      ? Array.from(servers.entries())
      : servers && typeof servers === "object"
        ? Object.entries(servers)
        : [];

  return entries.map(([address, server]) => {
    const serverError = server?.error;

    return {
      address: redactMongoUris(String(address)),
      name: serverError?.name ?? null,
      code:
        typeof serverError?.code === "string"
          ? redactMongoUris(serverError.code)
          : (serverError?.code ?? null),
      message:
        typeof serverError?.message === "string"
          ? redactMongoUris(serverError.message)
          : null,
    };
  });
}

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (mongoose.connection.readyState === 2 && connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = undefined;

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured in server/.env.");
  }

  connectionPromise = mongoose
    .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
    .then(() => {
      console.log("MongoDB connected successfully.");
      return mongoose.connection;
    })
    .catch((error) => {
      connectionPromise = undefined;
      const errorType =
        error instanceof Error ? error.name : "UnknownConnectionError";
      const cause = error?.cause;

      console.error("MongoDB connection diagnostics:", {
        name: errorType,
        code:
          typeof error?.code === "string"
            ? redactMongoUris(error.code)
            : (error?.code ?? null),
        message:
          typeof error?.message === "string"
            ? redactMongoUris(error.message)
            : "No error message provided.",
        cause: cause
          ? {
              name: cause.name ?? null,
              message:
                typeof cause.message === "string"
                  ? redactMongoUris(cause.message)
                  : null,
            }
          : null,
        servers: getServerDiagnostics(error?.reason?.servers),
      });

      throw new Error(
        `MongoDB connection failed (${errorType}). Check Atlas network access, database credentials, and cluster availability.`,
        { cause: error },
      );
    });

  return connectionPromise;
}

module.exports = connectDB;
