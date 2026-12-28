/**
 * Database 页的弹窗统一走 naive-ui 全局 dialog（window.$dialog，见 plugins/discreteApi.ts），
 * 不再自绘 Ace artDialog，减少重复样式与 DOM。
 *
 * 旧页是 artDialog，Enter 等于点默认按钮。naive dialog 没有内置 Enter 快捷键，
 * 现由全局插件 plugins/dialogKeyboard.ts 统一补齐（← → 切按钮 / Enter 确定 / Esc 取消），
 * 本文件不再自己绑键盘监听 —— 两份监听会各点一次按钮。
 */

/** 对应旧页 artDialog 的 title + content + OK */
export function openAlert(title: string, message: string) {
  const dialog = (window as any).$dialog;
  if (!dialog) {
    return;
  }
  dialog.error({
    title,
    content: message,
    positiveText: 'OK',
    onPositiveClick: () => true,
  });
}

/** 对应旧页 artDialog 的 okValue=Confirm / cancelValue=Cancel */
export function openConfirm(title: string, message: string, onConfirm: () => void) {
  const dialog = (window as any).$dialog;
  if (!dialog) {
    return;
  }
  dialog.warning({
    title,
    content: message,
    positiveText: 'Confirm',
    negativeText: 'Cancel',
    onPositiveClick: () => {
      onConfirm();
    },
  });
}
