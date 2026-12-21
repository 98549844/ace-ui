# 亮色 / 暗色模式适配约定（新增菜单页必读）

从旧 Thymeleaf 页 1:1 迁移过来的菜单页，样式是**硬编码的 light 配色**（白底 `#fff`、表头 `#f5f5f5`、
深灰文字 `#393939` / `#3f4a56`、边框 `#ddd` / `#e2e2e2`）。naive-ui 的主题只覆盖自己渲染的组件，
管不到这些字面色值 —— 所以**每个新菜单页都必须自己补一份暗色覆盖**，否则切到暗色后会出现
"壳层是暗的、内容区白底深字"的情况。

## 0. 框架能给的都用框架的

**已经有现成能力的，不要自己写**：

- 壳层（侧栏 / 顶栏 / tabs）以及所有 naive 组件：`n-config-provider :theme="darkTheme"` 自动变暗，零额外代码。
- `body` 的背景色与文字色：`<NGlobalStyle />`。
- 主题记忆：`useStorage`（`@vueuse/core` 已在依赖里）。
- 需要读主题色值做 JS 侧计算：naive 的 `useThemeVars()`；需要跟随主题色的离散 API：`createDiscreteApi({ theme })`（见 `src/plugins/naiveDiscreteApi.ts`）。
- 判断当前是否暗色：`useDesignSettingStore().darkTheme` 或 `hooks/setting/useDesignSetting` 的 `getDarkTheme`。

**框架确实给不了的部分**：从旧页迁移来的手写 CSS（白底 `#fff`、`#f5f5f5` 表头、`#393939` 文字）。
naive 的暗色是 CSS-in-JS，只作用于它自己渲染的组件；`useThemeVars()` 返回的是 JS 对象、不是全局 CSS 变量，
外部样式表消费不到。所以 `ace-dark.less` 的变量表 + `body.ace-dark` 开关 + 每页覆盖块 是必要的最小层，
色值直接对齐 naive 暗色调色板（如 `--ace-surface: #18181c` = naive 的 `cardColor`），不要再自造配色。

## 1. 机制（照抄即可，不要另造一套）

| 环节 | 位置 | 说明 |
| --- | --- | --- |
| 开关 | `src/layout/components/Header/ProjectSetting.vue` | Theme 开关绑 `designStore.darkTheme`，**页面内不要再放自己的明暗按钮** |
| 记忆 | `src/App.vue` | `useStorage('ace-dark-theme')`（`@vueuse/core` 现成 hook）落 localStorage，刷新/重开浏览器仍保持 |
| 挂类 | `src/App.vue` | `watchEffect` 按 `darkTheme` 给 `<body>` 挂/摘 `ace-dark` 类，全站唯一开关点 |
| body 底色 | `<NGlobalStyle />`（`src/App.vue` 模板） | naive 官方组件，按当前主题给 `body` 设背景色与文字色，不用手写 |
| 变量 | `src/styles/ace-dark.less` | `body.ace-dark` 下的 `--ace-*` 变量；已由 `styles/index.less` 全局引入，色值对齐 naive 暗色调色板 |

可用变量（**只准用这些，不要自己造**；引用未定义的变量等于无效声明，浏览器会直接丢弃，页面回落到 light 值）：

```
--ace-text          正文文字（rgba(255,255,255,.82)）
--ace-text-strong   强调文字（#fff）
--ace-text-weak     次要/占位文字（rgba(255,255,255,.5)）
--ace-border        边框、分割线
--ace-head-bg       表头、卡片头底色（#26262a）
--ace-surface       卡片/面板底色（#1b1b1f）
--ace-hover         行 hover 底色
--ace-link          链接色（#70c0e8）
```

## 2. 新页面 checklist

1. **light 模式一个字面值都不要改**。原页的字面色值保持原样（1:1 复刻要求），暗色只做覆盖。
2. 在页面样式文件（或 `.vue` 的 `<style scoped>`）**末尾**追加一个暗色块：

   ```less
   /* 暗色: xxx 原本是硬编码 light 配色 */
   body.ace-dark & {
     color: var(--ace-text);

     .page-header {
       border-bottom-color: var(--ace-border);
     }

     .some-table {
       th { background: var(--ace-head-bg); border-color: var(--ace-border); color: var(--ace-text); }
       td { border-color: var(--ace-border); color: var(--ace-text); }
       tbody tr:hover { background: var(--ace-hover); }
     }
   }
   ```

   - scoped 样式里写 `body.ace-dark &` 会编译成 `body.ace-dark .页面根类[data-v-xxx] ...`，能命中根节点；
     页内继续用 `:deep()` 也没问题。
   - **telegate 到 body 的弹窗**（自定义 dialog / modal / dropdown）不在页面根节点里，必须写非 scoped 规则：
     `body.ace-dark .ace-dialog { ... }`。

3. **全局选择器改不动 scoped 页面**：不要图省事在全局 css 里写 `.some-table th`，会被 `[data-v-xxx]` 的优先级压住。
4. **原生表单控件必须显式改**：`input` / `select` / `textarea` 的底色是浏览器 UA 默认白，光改 `border`/`color`
   不管用，必须 `background: transparent`；下拉展开后的选项列表由 UA 绘制，还要加 `color-scheme: dark`。

   ```less
   body.ace-dark & {
     input, select, textarea {
       background: transparent;
       border-color: var(--ace-border);
       color: var(--ace-text);
       color-scheme: dark;
     }
   }
   ```

5. **注意层叠优先级**：light 样式里如果有 `.search-bar .level-select { background: #fff }` 或 `#report-level {...}`
   这类类/ID 选择器链，它的优先级会高于暗色块里的 `select {...}` —— 暗色块要写**同等或更高优先级**的选择器
   （如 `.search-bar .level-select { ... }`），或必要的 `!important`。
6. **第三方运行时 css**（editormd、FullCalendar 等）如果是在我们构建产物之后动态加载的，同优先级会被它盖掉，
   只能 `!important`；优先用它们自己的变量（如 FullCalendar 6 的 `--fc-*`）而不是硬压。
7. **滚动容器**：自己写 `overflow: auto` 的容器，暗色下滚动条轨道仍是白条，需要
   `scrollbar-color` + `::-webkit-scrollbar-*` 规则。
8. **iframe / 后端渲染页**（如 NextDoc 里的 `doc.html`）内部改不到，只把外层白底改透明即可，不要试图改内部。
9. 每改一处，往 `application/process.md` 追加一行台账（`| 时间 | 模块 | 内容 | 状态 |`，状态写「待Review」），
   且**等用户 review 后再 commit**。

## 3. 验证方法

```bash
export PATH="/Users/garlam/.nvm/versions/node/v22.23.5/bin:$PATH"
cd /Users/garlam/IdeaProjects/ace-ui && pnpm -s type-check
```

浏览器里（`http://localhost:8080`）打开页面 → 点顶栏最后一个按钮打开 Project config → 打开 Theme 开关 →
在控制台/自动化里跑下面这段，`light` 数组应该为空：

```js
const out = [];
document.querySelectorAll('*').forEach((el) => {
  const r = el.getBoundingClientRect();
  if (r.width * r.height < 15000) return; // 只看有实际面积的大块
  const bg = getComputedStyle(el).backgroundColor;
  const m = bg.match(/[\d.]+/g);
  if (!m) return;
  const [R, G, B, A] = m.map(Number);
  if ((A === undefined || A > 0.5) && R > 195 && G > 195 && B > 195) out.push(el);
});
out.length; // 期望 0
```

> 注意两个坑：
> 1. 主题现在**已持久化**（`localStorage['ace-dark-theme']`）。自动化验证时 `page reload` 之后页面仍是暗色，
>    这时再点 Theme 开关会把它**关掉**——脚本里要先判断 `.dark-theme-switch` 是否已带 `n-switch--active`，
>    已经是暗色就跳过点击。
> 2. 面积阈值会把小的原生控件漏掉，表单多的页面建议单独扫一遍 `input, select, textarea`。

## 4. 已适配范围

截至 2026-12-21，左栏所有菜单页（Index / Introduction / 功能介绍 / AI / Calendar / Elfinder / Files / Gallery /
Media / PDF / NextDoc / 用户管理(用户/角色/权限/菜单) / 报告列表(含 editormd 编辑页) / Database / WebSocket /
Notifications / Web Recorder / QRCode / Functions / MiniMax / 各 naive 示例页）的内容区已适配暗色，
逐页扫描浅色残留为 0。新增页面按上面的 checklist 补即可。
