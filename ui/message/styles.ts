/** 样式限定于 Shadow Root，显式重置字号，动画不占用定位层 transform。 */
export const messageStyles = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 1100;
  pointer-events: none;
  color-scheme: light;
}
[hidden] {
  display: none !important;
}
* {
  box-sizing: border-box;
}
.surface {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 320px;
  max-width: calc(100vw - 32px);
  pointer-events: auto;
  font:
    14px/1.57 -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif;
  color: var(--text);
}
.card {
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  box-shadow:
    0 6px 16px #0002,
    0 3px 6px #0001;
  animation: enter 0.18s ease-out;
  max-height: calc(100vh - 32px);
  overflow: auto;
  overflow-wrap: anywhere;
}
.leaving {
  animation: leave 0.15s ease-in forwards;
}
.header {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-weight: 600;
  font-size: 16px;
  line-height: 1.5;
}
.icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--danger);
  color: white;
  margin-top: 2px;
  font-size: 14px;
}
.content {
  white-space: pre-wrap;
}
.header + .content {
  margin-top: 8px;
}
.footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
button {
  font: inherit;
  cursor: pointer;
  min-height: 32px;
  padding: 4px 15px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  transition: filter 0.15s;
}
button:hover {
  filter: brightness(0.94);
}
button:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
button:disabled {
  cursor: default;
  opacity: 0.65;
}
.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}
.danger {
  background: var(--danger);
  border-color: var(--danger);
}
.busy::before {
  content: "";
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-right: 8px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes enter {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes leave {
  to {
    opacity: 0;
    transform: translateY(-4px) scale(0.98);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .card,
  .busy::before {
    animation: none;
  }
}
`;
