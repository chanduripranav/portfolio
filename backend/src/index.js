// Worker entry point. Keep only Worker entrypoints as exports here.
import { handleRequest } from "./handler.js";

export { UsageGuard } from "./usage-guard.js";

export default {
  fetch: (request, env) => handleRequest(request, env),
};
