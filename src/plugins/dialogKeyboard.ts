/**
 * 全局 dialog 键盘操作：← → 在按钮间切换，Enter 执行当前按钮，Esc 取消。
 *
 * 为什么做成全局而不是逐个弹窗加监听：全仓有 16 处 `dialog.warning/info/error`（files / gallery /
 * media / users / roles / setting …），逐个加会重复 16 份同样的键盘逻辑。这里只在 document 上注册
 * 一个捕获监听，按 DOM 找「当前最上层弹窗」的操作按钮，一处实现覆盖所有弹窗 —— 包括
 * `createDiscreteApi` 的 `window.$dialog`（它渲染在独立的 app 里，但同样挂在 body 下）。
 *
 * 「选中」视觉不自己画：把焦点放到按钮上，naive 会把内联的 --n-border 换成 --n-border-focus
 * （primary 主题蓝、warning 亮橙…），这就是弹窗原本的选中效果。
 *
 * 按钮顺序约定：naive 全局 dialog 是 [negative, positive]，旧站自绘卡片 `.ace-dialog` 也是
 * [Cancel, OK]，所以「最后一个 = 主按钮（确定）」两边都成立。
 *
 * Esc 必须由我们点按钮，而不是让 naive 自己关窗：naive 的 Esc 只是把 show 置 false，
 * 不会走 onNegativeClick/onClose，业务清理逻辑会被跳过。这里拦下后真的 click 一次取消按钮，
 * 行为与鼠标操作完全一致。
 */

/**
 * 三类「确认型」弹窗：
 * 1. naive 全局 dialog（files/gallery/media 的删除确认等）：.n-dialog
 * 2. 旧站移植页的自绘卡片：.ace-dialog
 * 3. 页面自己写的 n-modal（preset="card"，如 files 的新建文件夹/新建文件）：.n-modal
 * 后两类靠 footer 里的按钮区认出来；只有 1~2 个按钮的才接管（3 个及以上交回鼠标）。
 */
const DIALOG_SELECTOR = '.n-dialog, .ace-dialog, .n-modal';
const BUTTON_SELECTOR = [
  '.n-dialog__action button', // naive dialog 的按钮区
  '.ace-dialog-actions button', // 旧站自绘卡片的按钮区
  '.n-card__footer button', // 页面自绘 n-modal 的 footer（取消/确定）
].join(', ');

/** 富文本/编辑器类弹窗里方向键和回车属于编辑器，整个弹窗不参与键盘接管 */
const EDITABLE_SURFACE_SELECTOR = 'iframe, [contenteditable="true"], .ck-editor, .ProseMirror';


let currentDialog: Element | null = null;
let currentButtons: HTMLButtonElement[] = [];
let index = -1;

/** 关闭后 naive 会先隐藏再卸载，只看 display 会误判，用测得到的盒模型尺寸判断 */
function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

/** 当前最上层弹窗：DOM 顺序最靠后的可见弹窗就是最后打开的那个 */
function topDialog(): Element | null {
  const dialogs = Array.from(document.querySelectorAll(DIALOG_SELECTOR)).filter(isVisible);
  return dialogs.length ? dialogs[dialogs.length - 1] : null;
}

function dialogButtons(dialog: Element): HTMLButtonElement[] {
  // 编辑器弹窗（CKEditor / contenteditable）不动，否则方向键会被抢走
  if (dialog.querySelector(EDITABLE_SURFACE_SELECTOR)) {
    return [];
  }
  const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>(BUTTON_SELECTOR)).filter(isVisible);
  // 只处理 1~2 个按钮的确认类弹窗；更多按钮的复杂面板交回鼠标
  return buttons.length > 2 ? [] : buttons;
}

function reset() {
  currentDialog = null;
  currentButtons = [];
  index = -1;
}

function isTextInput(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) {
    return false;
  }
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
}

/**
 * 把焦点放到当前索引的按钮上 —— 「选中」视觉完全交给 naive 原生实现：
 * 按钮一旦 focus，naive 会把内联的 --n-border 换成 --n-border-focus
 * （primary 主题蓝、warning 亮橙…），这就是弹窗里原本就有的选中效果，不另画外圈。
 * @param force false 时如果弹窗内的输入框正被编辑，就不抢焦点（新建文件夹要先打字）
 */
function focusCurrent(force = true) {
  const button = currentButtons[index] ?? null;
  if (!button) {
    return;
  }
  if (!force && currentDialog?.contains(document.activeElement) && isTextInput(document.activeElement)) {
    return;
  }
  // preventScroll: 换按钮时不要把弹窗内容顶得滚动一下
  button.focus({ preventScroll: true });
}

/**
 * 重新嗅探当前弹窗；换了弹窗或按钮数量变化才重置高亮位置，
 * 否则每次按键都会把光标弹回主按钮。
 */
function sync(): boolean {
  const dialog = topDialog();
  if (!dialog) {
    reset();
    return false;
  }
  const buttons = dialogButtons(dialog);
  if (buttons.length === 0) {
    reset();
    return false;
  }
  if (dialog !== currentDialog || buttons.length !== currentButtons.length) {
    reset();
    currentDialog = dialog;
    currentButtons = buttons;
    // 默认停在主按钮（右侧最后一个），Enter 直接就是"确定"
    index = buttons.length - 1;
    // 焦点挪到主按钮，naive 会自己画上选中边框；弹窗里有输入框时让给输入框
    focusCurrent(false);
    return true;
  }
  currentButtons = buttons;
  if (index >= buttons.length) {
    index = buttons.length - 1;
  }
  return true;
}

function onKeydown(event: KeyboardEvent) {
  if (!sync()) {
    return;
  }
  // 输入法组合中的按键（如拼音候选框回车）不接管
  if (event.isComposing) {
    return;
  }
  // Tab 之类的操作可能把焦点挪到另一个按钮上，以真实焦点为准，免得视觉和承接键对不上
  const focused = document.activeElement;
  if (focused instanceof HTMLButtonElement && currentButtons.includes(focused)) {
    index = currentButtons.indexOf(focused);
  }
  // 弹窗里有输入框且正在输入时才让出按键，否则方向键/回车都属于弹窗
  const typing = currentDialog !== null && currentDialog.contains(document.activeElement) && isTextInput(document.activeElement);

  if (event.key === 'Escape') {
    // Esc 固定 = 取消（左侧第一个按钮）；单按钮提示框就点那个按钮关掉
    event.preventDefault();
    event.stopPropagation();
    currentButtons[0]?.click();
    return;
  }

  if (event.key === 'Enter' || event.key === 'NumpadEnter') {
    if (typing) {
      return;
    }
    const button = currentButtons[index] ?? currentButtons[currentButtons.length - 1];
    if (!button) {
      return;
    }
    // 不能指望「焦点已在按钮上，浏览器会自己 click」：真实键盘下 Enter 确实能激活按钮，
    // 但移除这些原生行为（以及脚本/远程派发的按键）就不一定了。统一 preventDefault 后再点一次，
    // preventDefault 已经挡掉原生激活，不会重复触发。
    event.preventDefault();
    event.stopPropagation();
    button.click();
    return;
  }

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (typing || currentButtons.length < 2) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    index = (index + step + currentButtons.length) % currentButtons.length;
    focusCurrent();
  }
}

export function setupDialogKeyboard() {
  if (typeof document === 'undefined') {
    return;
  }
  // dev 下 main.ts 热更新会再次执行本函数，用 window 标记保证监听只注册一次
  const installedFlag = '__aceDialogKeyboardInstalled';
  if ((window as unknown as Record<string, unknown>)[installedFlag]) {
    return;
  }
  (window as unknown as Record<string, unknown>)[installedFlag] = true;
  // capture: 比页面自己的键盘监听（files 页的 handleKeydown 等）更早，且能拦住 naive 自带的 Esc 关窗
  document.addEventListener('keydown', onKeydown, true);
  // 弹窗是 teleport 到 body 的直接子节点，只监听这一层开销极小；
  // 弹窗一出现就把焦点放到主按钮，naive 会给它画上选中边框，用户不用先按一下方向键。
  // naive 自己的 autofocus 可能晚于本回调把焦点丢给第一个按钮（取消），所以下一轮事件循环再校正一次。
  new MutationObserver(() => {
    sync();
    setTimeout(() => sync(), 0);
  }).observe(document.body, { childList: true });
}
