import { createWorkflowPreviewSource } from "./resources";
import { mountNodeCanvas } from "./canvas.js";

mountNodeCanvas(document, createWorkflowPreviewSource(true), {
  initialExample: "vector",
});
