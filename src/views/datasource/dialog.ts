/**
 * Database 页的弹窗统一走 naive-ui 全局 dialog（window.$dialog，见 plugins/discreteApi.ts），
 * 不再自绘 Ace artDialog，减少重复样式与 DOM。
 * 旧页是 artDialog，Enter 等于点默认按钮；naive dialog 没有内置 Enter 快捷键，
 * 这里补一条：按 Enter 直接点弹窗的主按钮（提示框 = OK，确认框 = Confirm），
 * 让 naive 自己走 onPositiveClick 收尾，避免手动 destroy 与内部状态打架。
 */
type DialogInstance = { destroy: () => void };

function positiveButton(): HTMLElement | null {
  const dialogs = document.querySelectorAll('.n-dialog');
  const current = dialogs[dialogs.length - 1];
  // 主按钮是 footer 里最后一个：error/warning 弹窗的按钮会带 n-button--error-type，不能只按 primary 类找
  const btns = current?.querySelectorAll('.n-dialog__action button');
  return (btns?.[btns.length - 1] as HTMLElement) ?? null;
}

function clickPrimary(): boolean {
  const btn = positiveButton();
  if (!btn) {
    return false;
  }
  btn.click();
  return true;
}

/** 给弹窗绑定 Enter；返回解绑函数，供按钮关闭时清理监听 */
function bindEnter(inst: DialogInstance) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') {
      return;
    }
    // 弹窗已经被按钮/遮罩关掉时只清理监听，避免误伤下一个弹窗
    if (!document.querySelector('.n-dialog')) {
      document.removeEventListener('keydown', onKey, true);
      return;
    }
    // 焦点在主按钮上时交给浏览器默认行为（Enter 触发该按钮 click）；
    // 焦点在 Cancel/关闭按钮/弹窗容器时，Enter 仍按旧页语义走主按钮。
    const primary = positiveButton();
    if (primary && document.activeElement === primary) {
      return;
    }
    e.preventDefault();
    if (!clickPrimary()) {
      inst.destroy();
    }
  };
  document.addEventListener('keydown', onKey, true);
  return () => document.removeEventListener('keydown', onKey, true);
}

/** 对应旧页 artDialog 的 title + content + OK */
export function openAlert(title: string, message: string) {
  const dialog = (window as any).$dialog;
  if (!dialog) {
    return;
  }
  const inst = dialog.error({
    title,
    content: message,
    positiveText: 'OK',
    onPositiveClick: () => true,
  });
  bindEnter(inst);
}

/** 对应旧页 artDialog 的 okValue=Confirm / cancelValue=Cancel */
export function openConfirm(title: string, message: string, onConfirm: () => void) {
  const dialog = (window as any).$dialog;
  if (!dialog) {
    return;
  }
  let unbind = () => {};
  const inst = dialog.warning({
    title,
    content: message,
    positiveText: 'Confirm',
    negativeText: 'Cancel',
    onPositiveClick: () => {
      unbind();
      onConfirm();
    },
  });
  unbind = bindEnter(inst);
}
