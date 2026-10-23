// 清理历史 Service Worker，避免旧缓存覆盖运行时数据源配置。
try {
  navigator.serviceWorker.getRegistrations().then(function (registrations) {
    registrations.forEach(function (registration) {
      // Do not unregister service workers belonging to other same-origin applications.
      const medicalScope = new URL('/ct-designer/', window.location.origin).href;
      if (registration.scope.startsWith(medicalScope)) {
        registration.unregister();
      }
    });
  });
} catch (error) {
  // 浏览器不支持 Service Worker 时忽略，不影响主应用启动。
}
