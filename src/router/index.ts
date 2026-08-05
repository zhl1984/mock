import { createRouter, createWebHistory } from "vue-router";

import { useUserStore } from "@/stores/user";

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("@/layouts/main/index.vue"),
      meta: {
        layout: "main",
        menu: false,
        requiresAuth: true,
      },
    },
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/login/index.vue"),
      meta: {
        layout: "fullscreen",
      },
    },
    {
      path: "/404",
      name: "not-found",
      component: () => import("@/views/not-found/index.vue"),
      meta: {
        layout: "fullscreen",
      },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found-catch-all",
      meta: {
        layout: "fullscreen",
      },
      redirect: (to) => ({
        path: "/404",
        query: { from: to.fullPath },
      }),
    },
  ],
});

router.beforeEach(async (to) => {
  const userStore = useUserStore();
  await userStore.initialize();

  if (to.meta.requiresAuth && !userStore.user) {
    return {
      path: "/login",
      query: { redirect: to.fullPath },
    };
  }

  if (to.name === "login" && userStore.user) {
    return { path: "/" };
  }

  return true;
});
