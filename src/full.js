// 全屏。exe 里走外壳的原生窗口，网页里走浏览器的全屏接口；都没有就不显示这个选项（比如嵌在别的页面里）。
const shell = () => window.runtime?.WindowFullscreen && window.runtime;
export const desktop = () => !!shell();
export const canFull = () => desktop() || !!document.fullscreenEnabled;
let on = false;
export const isFull = () => (desktop() ? on : !!document.fullscreenElement);
export function setFull(v) {
  const s = shell(); on = v;
  if (s) return v ? s.WindowFullscreen() : s.WindowUnfullscreen();
  if (v !== !!document.fullscreenElement) (v ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => { /* 浏览器不让就算了 */ });
}
