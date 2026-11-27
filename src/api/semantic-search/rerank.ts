/** API 入口保留原契约，业务模拟状态归 src/mock 所有。 */
export {
  startLocalRerank as startRerank,
  getLocalRerank as getRerankTask,
  pauseLocalRerank as pauseRerank,
  resumeLocalRerank as resumeRerank,
  updateLocalThreshold as updateRerankThreshold,
} from "@/mock/semantic-search/rerank";
