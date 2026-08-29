import { createApp } from "vue";
import App from "./App.vue";
import "ant-design-vue/dist/reset.css";
import "../styles/theme.css";
import "./styles.less";

// 独立入口默认深色；后续仅由宿主 INIT/SET_CONTEXT 的 theme 参数切换。
document.documentElement.classList.add("theme-dark");

createApp(App).mount("#app");
