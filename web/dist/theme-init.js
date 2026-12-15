// 首屏主题：等 React 挂载再 toggle 会先闪一帧白/黑（FOUC）。
//
// 单独文件而不是内联 <script>：CSP 是 `script-src 'self'`，内联会被拦掉
// （见 web/assets.rs 的 skeleton_has_no_inline_script）。同步脚本放在 <head>
// 里，解析阶段就落好 .dark。
//
// 只在用户明确选过主题时处理；没选过保持默认浅色，与 ThemeProvider 一致。
(function () {
  try {
    var saved = localStorage.getItem('pace_forge_theme');
    if (!saved) return;
    var dark =
      saved === 'dark' ||
      (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {
    /* localStorage 不可用时忽略 */
  }
})();
