import { defineAsyncComponent, defineComponent, h } from "vue";

/** 公共属性面板按需加载，真实对象快照由标签面板通过消息同步。 */
const CommonPropertyPanel = defineAsyncComponent(
  () => import("../common/PropertyPanel.vue"),
);

/** 2D 属性面板适配组件：未收到真实对象快照前保持空状态。 */
export const TwoDPropertyPanel = defineComponent({
  name: "TwoDPropertyPanel",
  // 适配层自行透传 attrs，关闭自动继承避免事件监听被重复绑定。
  inheritAttrs: false,
  setup(_, { attrs }) {
    return () => h(CommonPropertyPanel, { ...attrs, showObjectIdentity: true });
  },
});
