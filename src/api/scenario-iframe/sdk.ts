import http from "../http-sdk";
import { createScenarioIframeRequests } from "./config";

export * from "./config";

/** Bound scenario API implementation for this transport. */
const scenarioIframeApi = createScenarioIframeRequests(http);
export default scenarioIframeApi;
