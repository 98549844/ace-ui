<template>
  <!-- 弹窗/按钮还原 Bootstrap3，走 naive 的组件主题变量，不再用 !important 覆盖组件内部样式 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-calendar">
    <div class="page-header">
      <h2 class="page-title">
        Full Calendar 6
        <small>›› editable events</small>
      </h2>
    </div>

    <div class="calendar-search">
      <label class="search-label" for="calendarMonthPicker">Calendar Search</label>
      <n-date-picker
        v-model:formatted-value="monthValue"
        type="month"
        clearable
        value-format="yyyy-MM"
        style="width: 180px"
        @update:formatted-value="onMonthPick"
      />
    </div>

    <div class="calendar-body">
      <div class="calendar-main">
        <div ref="calendarEl" class="calendar-canvas"></div>
      </div>
    </div>

    <!-- 新建事件（样式对齐旧页 Bootstrap3 弹窗） -->
    <n-modal v-model:show="showCreate" preset="card" class="new-event-modal" title="New Event:">
      <div class="create-range">From {{ createRange.start }} to {{ createRange.end }}</div>
      <div class="level-row">
        <n-radio-group v-model:value="createForm.level" size="large" class="level-group">
          <n-radio
            v-for="item in levels"
            :key="item.value"
            :value="item.value"
            :class="'ne-radio ne-radio-' + item.value"
          >
            {{ item.label }}
          </n-radio>
        </n-radio-group>
      </div>
      <n-input
        v-model:value="createForm.event"
        class="ne-textarea"
        type="textarea"
        placeholder="New Event"
        :rows="3"
        @keydown.enter.shift.prevent="submitCreate"
      />
      <template #footer>
        <n-space justify="end">
          <n-button @click="cancelCreate">取消</n-button>
          <n-button type="primary" :loading="saving" @click="submitCreate">确定</n-button>
        </n-space>
      </template>
    </n-modal>

    <!-- 事件详情 / 编辑 -->
    <n-modal v-model:show="showDetail" preset="card" class="event-detail-modal" title="Event">
      <!-- 不用 autosize: 它会顶掉 naive 自带的 resizable(高度被内容撑死), 旧页是可直接拖拽拉高的 -->
      <n-input
        v-model:value="detailForm.event"
        class="ne-textarea"
        type="textarea"
        :readonly="!editing"
        :rows="10"
      />
      <template #footer>
        <n-space justify="space-between" style="width: 100%">
          <n-button v-if="!editing" type="error" quaternary @click="removeCurrentEvent">delete</n-button>
          <n-space>
            <template v-if="editing">
              <n-button @click="editing = false">取消</n-button>
              <n-button type="primary" :loading="saving" @click="saveCurrentEvent">保存</n-button>
            </template>
            <template v-else>
              <n-button @click="editing = true">edit</n-button>
              <n-button type="primary" @click="showDetail = false">确定</n-button>
            </template>
          </n-space>
        </n-space>
      </template>
    </n-modal>

    <!-- 未来 3 天提醒（旧页在加载当月事件时弹出的 Calendar reminder） -->
    <n-modal
      v-model:show="showReminder"
      preset="card"
      class="calendar-reminder-modal"
      style="width: 520px"
      title="Calendar reminder"
    >
      <p class="reminder-head">未来3天日程提醒（按日期分组）：</p>
      <div v-for="group in reminders" :key="group.date" class="reminder-group">
        <h4>{{ group.date }}</h4>
        <ul>
          <li v-for="(name, index) in group.events" :key="`${group.date}-${index}`">{{ name }}</li>
        </ul>
      </div>
      <template #footer>
        <n-space justify="end">
          <n-button type="primary" @click="showReminder = false">确定</n-button>
        </n-space>
      </template>
    </n-modal>
    </div>
  </n-config-provider>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
  import { NButton, NConfigProvider, NDatePicker, NInput, NModal, NRadio, NRadioGroup, NSpace, useMessage } from 'naive-ui';
  import { Calendar } from '@fullcalendar/core';
  import type { EventClickArg, EventDropArg, EventInput } from '@fullcalendar/core';
  import dayGridPlugin from '@fullcalendar/daygrid';
  import multiMonthPlugin from '@fullcalendar/multimonth';
  import timeGridPlugin from '@fullcalendar/timegrid';
  import interactionPlugin from '@fullcalendar/interaction';
  import {
    deleteEvent,
    dropEvent,
    getCurrentMonthEvents,
    getEventsByMonth,
    newEvent,
    updateEvent,
    type CalendarEvent,
  } from '@/api/calendar';
  import { aceDialogTheme } from '@/theme/ace';

  defineOptions({ name: 'CalendarPage' });

  const message = useMessage();

  const calendarEl = ref<HTMLElement | null>(null);
  let calendarApi: Calendar | null = null;

  // label-* 与旧页 Ace 的 label 配色一一对应
  const levels = [
    { value: 'info', label: 'info', className: 'label-info' },
    { value: 'success', label: 'success', className: 'label-success' },
    { value: 'important', label: 'important', className: 'label-important' },
    { value: 'normal', label: 'normal', className: 'label-grey' },
    { value: 'event', label: 'event', className: 'label-purple' },
    { value: 'follow', label: 'follow', className: 'label-follow' },
  ];

  // 三个月视图的标题：
  // 同年 -> "October ~ December 2026"
  // 跨年 -> "December 2026 ~ February 2027"（年份各跟各的月份，跨年时两个年份都出现）
  const SEASON_MONTHS = 3;

  /**
   * FullCalendar 的格式化回调给的是 ZonedMarker（真正的日期在 `.marker` 里），
   * 不是 Date，所以这里统一从 marker 取。
   */
  type SeasonTitleMarker = { marker: Date };
  type SeasonTitleArg = { date?: SeasonTitleMarker; start?: SeasonTitleMarker; end?: SeasonTitleMarker };

  function seasonTitle(arg: SeasonTitleArg): string {
    const startMarker = arg?.start?.marker || arg?.date?.marker;
    if (!startMarker) return '';
    const start = new Date(startMarker);
    // end 是开区间（下个月 1 号），回退一天拿到真正的最后一天
    const endMarker = arg?.end?.marker;
    const end = endMarker
      ? new Date(endMarker)
      : new Date(start.getFullYear(), start.getMonth() + SEASON_MONTHS, 1);
    if (endMarker) end.setDate(end.getDate() - 1);

    const monthName = (d: Date) => new Intl.DateTimeFormat('en', { month: 'long' }).format(d);

    if (start.getFullYear() === end.getFullYear()) {
      return `${monthName(start)} ~ ${monthName(end)} ${start.getFullYear()}`;
    }
    return `${monthName(start)} ${start.getFullYear()} ~ ${monthName(end)} ${end.getFullYear()}`;
  }

  const monthValue = ref<string | null>(null);

  const showCreate = ref(false);
  const showDetail = ref(false);
  const showReminder = ref(false);
  const saving = ref(false);
  const editing = ref(false);

  const createRange = reactive({ start: '', end: '' });
  const createForm = reactive({ event: '', level: 'info', startDate: '', endDate: '' });
  const detailForm = reactive({ event: '', id: 0 });

  const reminders = ref<Array<{ date: string; events: string[] }>>([]);

  function classNameOf(level: string): string {
    const hit = levels.find((item) => item.value === level);
    return hit ? hit.className : 'label-info';
  }

  function toEventInput(item: CalendarEvent): EventInput {
    const rawId = item.Id ?? item.id;
    const hasId = rawId !== undefined && rawId !== null;
    return {
      // FullCalendar v6 会把 undefined 的 id 变成字符串 "undefined"，必须过滤
      ...(hasId ? { id: String(rawId) } : {}),
      title: item.event,
      start: item.startDate,
      end: item.endDate,
      className: classNameOf(item.level),
      extendedProps: hasId ? { eventId: rawId } : {},
    };
  }

  // 用时间戳绕开 alova 的 GET 内存缓存（否则新建/删除后重新拉当月还是旧数据）
  function bustFix(): number {
    return Date.now();
  }

  // 已加载的「年-月」，用于 datesSet 去重（同一个月不重复请求）
  let loadedKey = '';
  // 请求序号：快速翻月时丢弃过期响应，避免旧月份的数据盖掉新月份
  let loadSeq = 0;
  // Season 视图需要整三个月滚动展示：给 contentHeight 一个固定数值，让 .fc-multimonth 自己滚，
  // 这样 FC 自带的 .fc-multimonth-header{position:sticky} 才会生效（星期行固定并跟当月日期对齐）
  let seasonAutoHeight = false;
  // Season 下关掉 FC 原生 select，改用下面的自定义跨月拖选
  let nativeSelectable = true;

  function monthKey(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}`;
  }

  function applyEvents(list: CalendarEvent[]) {
    calendarApi?.removeAllEvents();
    list.forEach((item) => calendarApi?.addEvent(toEventInput(item)));
  }

  /*
   * 首次进入：照旧页 calendar.html 的做法，先拉一次 getCurrentMonthEvents（后端返回前/当/后三个月），
   * 既用于渲染首屏事件，也用来弹「未来 3 天提醒」。
   * 不能只靠 FullCalendar 的 datesSet —— 该回调在部分时序下（首帧/隐藏容器）可能拿不到数据，导致首屏空白。
   */
  async function loadInitialWindow() {
    const seq = ++loadSeq;
    try {
      const list = ((await getCurrentMonthEvents(bustFix())) || []) as CalendarEvent[];
      if (seq !== loadSeq) return;
      applyEvents(list);
      loadedKey = monthKey(new Date().getFullYear(), new Date().getMonth() + 1);
      buildReminders(list);
    } catch (e) {
      message.error((e as Error).message || '加载日历事件失败');
    }
  }

  function buildReminders(list: CalendarEvent[]) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const groups: Record<string, string[]> = {};
    list.forEach((item) => {
      const start = new Date(item.startDate);
      if (Number.isNaN(start.getTime())) return;
      const eventDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const days = (eventDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
      if (days >= 0 && days <= 3) {
        const key = item.startDate;
        if (!groups[key]) groups[key] = [];
        groups[key].push(item.event);
      }
    });
    reminders.value = Object.keys(groups)
      .sort()
      .map((date) => ({ date, events: groups[date].sort() }));
    if (reminders.value.length) showReminder.value = true;
  }

  async function loadMonth(year: number, month: number, force = false) {
    const key = monthKey(year, month);
    if (!force && key === loadedKey) return;
    // 先占位，避免同一月份的并发 datesSet 请求重复打后端
    loadedKey = key;
    const seq = ++loadSeq;
    try {
      const list = ((await getEventsByMonth(year, month, bustFix())) || []) as CalendarEvent[];
      if (seq !== loadSeq) return;
      applyEvents(list);
    } catch (e) {
      message.error((e as Error).message || '加载按月事件失败');
    }
  }

  /**
   * Season 视图（连续三个月）取数：后端 getEventsBy 本身返回「前/中/后」三个月，
   * 所以只要按这三个月中间那个月请求一次，拿到的正好是视图上要展示的三个月。
   */
  async function loadSeason(startYear: number, startMonth: number, force = false) {
    const key = `season-${startYear}-${String(startMonth).padStart(2, '0')}`;
    if (!force && key === loadedKey) return;
    loadedKey = key;
    const seq = ++loadSeq;
    let midMonth = startMonth + 1;
    let midYear = startYear;
    if (midMonth > 12) {
      midMonth -= 12;
      midYear += 1;
    }
    try {
      const list = ((await getEventsByMonth(midYear, midMonth, bustFix())) || []) as CalendarEvent[];
      if (seq !== loadSeq) return;
      applyEvents(list);
    } catch (e) {
      message.error((e as Error).message || '加载日历事件失败');
    }
  }

  /**
   * 自定义按钮的 title 会被 FullCalendar 设成按钮文字（Season），
   * 而内置视图按钮的 title 是「month view / week view / day view」，
   * 这里统一成「Season view」，避免鼠标悬停提示和其余按钮不一致。
   */
  function syncSeasonButtonTitle() {
    const btn = calendarApi?.el?.querySelector('.fc-seasonBtn-button') as HTMLElement | null;
    if (btn && btn.getAttribute('title') !== 'season view') {
      btn.setAttribute('title', 'season view');
    }
  }

  /**
   * Season 视图是竖排三个月、可滚动：
   * 进入 Season 时把滚动条滚到「今天」所在的那个月。
   */
  function scrollSeasonToToday() {
    const el = calendarApi?.el;
    if (!el) return;
    const view = calendarApi?.view;
    if (!view) return;
    // 今天不在当前三个月范围内就不滚（用户翻到别的季节时保持原位置）
    const start = view.currentStart.getTime();
    const end = view.currentEnd.getTime();
    const now = Date.now();
    if (now < start || now >= end) return;

    const today = new Date();
    // multiMonth 竖排：锚点是「今天所在月份」整块，而不是某一天的格子
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const monthEl = el.querySelector(`.fc-multimonth-month[data-date="${key}"]`) as HTMLElement | null;
    if (!monthEl) return;

    // Season 不再有内部滚动条（滚动交给页面），所以要找真正的可滚祖先：可能是 window，
    // 也可能是 layout 的内容容器
    const scroller = scrollParentOf(monthEl);
    const scTop = scroller === null ? 0 : scroller.getBoundingClientRect().top;
    const mRect = monthEl.getBoundingClientRect();
    // 顶部留出 sticky 的月标题 + 星期行的高度
    const guard = 96;
    if (mRect.top >= scTop + guard - 4 && mRect.bottom <= window.innerHeight) return;
    const delta = mRect.top - scTop - guard;
    if (Math.abs(delta) < 4) return;
    if (scroller === null) {
      window.scrollBy(0, delta);
    } else {
      scroller.scrollTop += delta;
    }
  }

  /** 找最近的可滚祖先；页面级滚动时返回 null（表示用 window） */
  function scrollParentOf(node: HTMLElement): HTMLElement | null {
    let p: HTMLElement | null = node.parentElement;
    while (p && p !== document.body) {
      const style = getComputedStyle(p);
      if (/(auto|scroll)/.test(style.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
      p = p.parentElement;
    }
    return null;
  }

  /* ---------------- Season 视图：固定高度的滚动区 + 跨月拖选 ----------------
     FC 的 multiMonth 每个月是一张独立表格，原生 select 跨不过月边界，
     所以 Season 下关掉原生 select，自己按 .fc-daygrid-day[data-date] 收集区间。 */

  function isSeasonView(): boolean {
    const view = calendarApi?.view as { type?: string; viewSpec?: { type?: string } } | undefined;
    if (!view) return false;
    return view.type === 'multiMonth' || view.type === 'season' || view.viewSpec?.type === 'multiMonth';
  }

  /**
   * FC 的 .fc-view-harness 也是 overflow:auto 的滚动祖先（contentHeight 用它做内部滚动），
   * Season 要让滚动交给页面、把 sticky 挂到外层，就得把它一起放开；离开 Season 再收回。
   * 同时在 multimonth 前插一条常驻的星期表头（三个月的列宽一致，一条就够，
   * 避免每个月自己的表头只在自己那段里粘住、两月交界处出现空档）。
   */
  const WEEK_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let seasonWeekBar: HTMLElement | null = null;

  function syncSeasonHarness() {
    const root = calendarApi?.el;
    if (!root) return;
    const isSeason = isSeasonView();
    const harness = root.querySelector('.fc-view-harness') as HTMLElement | null;
    harness?.classList.toggle('ace-season-harness', isSeason);
    // 双保险：FC 重绘后可能把 class 冲掉，这里直接写 inline，离开 season 再清掉。
    // 只要 harness / 视图根任一层还是 overflow:auto，translate 出来的星期条就会被裁掉。
    if (harness) harness.style.overflow = isSeason ? 'visible' : '';
    const viewRoot = root.querySelector('.fc-season-view') as HTMLElement | null;
    if (viewRoot) viewRoot.style.overflow = isSeason ? 'visible' : '';

    if (!isSeason) {
      seasonWeekBar?.remove();
      weekBarDy = 0;
      return;
    }
    const multi = root.querySelector('.fc-multimonth') as HTMLElement | null;
    if (!multi) return;
    if (!seasonWeekBar) {
      seasonWeekBar = document.createElement('div');
      seasonWeekBar.className = 'ace-season-weekbar';
      WEEK_LABELS.forEach((label) => {
        const cell = document.createElement('span');
        cell.textContent = label;
        seasonWeekBar?.appendChild(cell);
      });
    }
    if (multi.previousElementSibling !== seasonWeekBar) {
      multi.parentElement?.insertBefore(seasonWeekBar, multi);
      weekBarDy = 0;
      seasonWeekBar.style.transform = '';
      seasonWeekBar.style.visibility = '';
    }
    scheduleWeekBarUpdate();
  }

  /* ---------------- Season 顶部星期条：JS 强制定位 ----------------
     naive 的 .n-layout 是 overflow: hidden，会把 position: sticky 的参照滚动容器锁成
     「自己永远不滚」的那个元素（实测：自造假容器里 sticky 正常、真实 layout 里滚走）。
     所以不用 sticky，改成每帧算一次 translate3d：只要自然位置越过了 header / tabs 下沿，
     就把它顶上（dy）贴住那条线，并限制不越过三个月表格的底部。 */

  /** 顶部被固定头部（PageHeader / TabsView）遮住的高度，星期条要贴在这条线下面 */
  function fixedTopOffset(): number {
    let bottom = 0;
    ['.n-layout-header', '.tabs-view'].forEach((sel) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) return;
      const pos = getComputedStyle(el).position;
      if (pos !== 'fixed' && pos !== 'absolute' && pos !== 'sticky') return;
      const rect = el.getBoundingClientRect();
      if (rect.bottom > bottom && rect.top < window.innerHeight) bottom = rect.bottom;
    });
    return bottom;
  }

  let weekBarDy = 0;
  let weekBarFrame = 0;

  function updateSeasonWeekBar() {
    const bar = seasonWeekBar;
    if (!bar || !bar.isConnected) return;
    const barHeight = bar.offsetHeight;
    // 自身带 transform 时 getBoundingClientRect 会偏移，先还原成「未位移时」的位置
    const naturalTop = bar.getBoundingClientRect().top - weekBarDy;
    const anchor = fixedTopOffset();
    const multi = bar.nextElementSibling as HTMLElement | null;
    // 三个月表格已经滚到 anchor 之上（内容都看不到了）就藏起来，
    // 但绝不能用「往上推」的方式收尾 —— 那样表头会退到 tabs 底下被遮住，看起来就是"星期消失了"。
    if (multi && multi.getBoundingClientRect().bottom - barHeight <= anchor) {
      weekBarDy = 0;
      bar.style.transform = '';
      bar.style.visibility = 'hidden';
      return;
    }
    const dy = naturalTop < anchor ? anchor - naturalTop : 0;
    weekBarDy = dy;
    bar.style.visibility = '';
    bar.style.transform = dy ? `translate3d(0, ${dy}px, 0)` : '';
  }

  function scheduleWeekBarUpdate() {
    if (weekBarFrame) return;
    weekBarFrame = window.requestAnimationFrame(() => {
      weekBarFrame = 0;
      updateSeasonWeekBar();
    });
  }

  /** 鼠标位置落在哪一天（YYYY-MM-DD），跨月时元素不同但 data-date 连续 */
  function dayDateAt(x: number, y: number): string {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const cell = el?.closest?.('.fc-daygrid-day') as HTMLElement | null;
    return cell?.getAttribute('data-date') || '';
  }

  function paintSeasonSelection(from: string, to: string) {
    const root = calendarApi?.el;
    if (!root) return;
    const lo = from <= to ? from : to;
    const hi = from <= to ? to : from;
    root.querySelectorAll<HTMLElement>('.fc-daygrid-day[data-date]').forEach((cell) => {
      const day = cell.getAttribute('data-date') || '';
      cell.classList.toggle('ace-season-selected', !!day && day >= lo && day <= hi);
    });
  }

  function clearSeasonSelection() {
    calendarApi?.el
      ?.querySelectorAll('.fc-daygrid-day.ace-season-selected')
      .forEach((cell) => cell.classList.remove('ace-season-selected'));
  }

  /** FC 的 select 给的是开区间结束日，这里保持一致（endStr = 最后一天 + 1） */
  function nextDay(ymd: string): string {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(y, m - 1, d + 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  let selDragging = false;
  let selAnchor = '';
  let selHover = '';

  function onSeasonPointerDown(e: PointerEvent) {
    if (e.button !== 0 || !isSeasonView()) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // 事件条 / “+n 更多” 的点选仍交给 FC
    if (target.closest('.fc-event') || target.closest('.fc-daygrid-more-link')) return;
    const day = (target.closest('.fc-daygrid-day') as HTMLElement | null)?.getAttribute('data-date') || '';
    if (!day) return;
    // 阻止原生文本选择，否则拖动时会选中一片日期数字
    e.preventDefault();
    selDragging = true;
    selAnchor = day;
    selHover = day;
    paintSeasonSelection(day, day);
  }

  function onSeasonPointerMove(e: PointerEvent) {
    if (!selDragging) return;
    const day = dayDateAt(e.clientX, e.clientY);
    if (!day || day === selHover) return;
    selHover = day;
    paintSeasonSelection(selAnchor, day);
  }

  function onSeasonPointerUp(e: PointerEvent) {
    if (!selDragging) return;
    selDragging = false;
    const day = dayDateAt(e.clientX, e.clientY) || selHover || selAnchor;
    const from = selAnchor;
    clearSeasonSelection();
    if (!from || !day) return;
    const startStr = from <= day ? from : day;
    const endStr = nextDay(from <= day ? day : from);
    openCreate({ startStr, endStr });
  }

  function onMonthPick(value: string | null) {
    if (!value) return;
    const [yearStr, monthStr] = value.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) return;
    const key = monthKey(year, month);
    // 选的是当前已加载的月份时，gotoDate 不会触发 datesSet，这里补一次刷新
    if (key === loadedKey) {
      loadMonth(year, month, true);
    }
    calendarApi?.gotoDate(new Date(year, month - 1, 1));
  }

  function openCreate(arg: { startStr: string; endStr: string }) {
    createRange.start = arg.startStr;
    createRange.end = arg.endStr;
    createForm.event = '';
    createForm.level = 'info';
    createForm.startDate = arg.startStr;
    createForm.endDate = arg.endStr;
    showCreate.value = true;
    calendarApi?.unselect();
  }

  function cancelCreate() {
    showCreate.value = false;
    calendarApi?.unselect();
  }

  async function submitCreate() {
    if (!createForm.event.trim()) {
      message.warning('请输入事件内容');
      return;
    }
    saving.value = true;
    try {
      const created = await newEvent({
        event: createForm.event.trim(),
        startDate: createForm.startDate,
        endDate: createForm.endDate,
        level: createForm.level,
      });
      calendarApi?.addEvent({
        id: created?.id !== undefined ? String(created.id) : undefined,
        title: createForm.event.trim(),
        start: createForm.startDate,
        end: createForm.endDate,
        className: classNameOf(createForm.level),
        extendedProps: { eventId: created?.id },
      } as EventInput);
      showCreate.value = false;
      calendarApi?.unselect();
      message.success('事件已创建');
    } catch (e) {
      message.error((e as Error).message || '创建事件失败');
    } finally {
      saving.value = false;
    }
  }

  function openDetail(arg: EventClickArg) {
    const rawId = arg.event.id;
    if (!rawId || rawId === 'undefined') {
      message.warning('该事件缺少 id，无法编辑');
      return;
    }
    detailForm.id = Number(rawId);
    detailForm.event = arg.event.title;
    editing.value = false;
    showDetail.value = true;
  }

  async function saveCurrentEvent() {
    if (!detailForm.event.trim()) {
      message.warning('事件内容不能为空');
      return;
    }
    saving.value = true;
    try {
      await updateEvent({ id: detailForm.id, event: detailForm.event.trim() });
      const ev = calendarApi?.getEventById(String(detailForm.id));
      ev?.setProp('title', detailForm.event.trim());
      editing.value = false;
      showDetail.value = false;
      message.success('事件已更新');
    } catch (e) {
      message.error((e as Error).message || '更新事件失败');
    } finally {
      saving.value = false;
    }
  }

  async function removeCurrentEvent() {
    saving.value = true;
    try {
      await deleteEvent({ id: detailForm.id });
      calendarApi?.getEventById(String(detailForm.id))?.remove();
      showDetail.value = false;
      message.success('事件已删除');
    } catch (e) {
      message.error((e as Error).message || '删除事件失败');
    } finally {
      saving.value = false;
    }
  }

  // 拖拽 / 改期：失败则回滚到原位
  async function onEventDrop(info: EventDropArg) {
    const rawId = info.event.id;
    const id = rawId && rawId !== 'undefined' ? rawId : null;
    if (!id) {
      message.error('事件缺少 id，已撤销拖拽');
      info.revert();
      return;
    }
    const startIso = info.event.start ? info.event.start.toISOString() : null;
    const endIso = info.event.end ? info.event.end.toISOString() : startIso;
    if (!startIso || !endIso) {
      message.error('事件缺少日期，已撤销拖拽');
      info.revert();
      return;
    }
    try {
      await dropEvent({ id, startDate: startIso, endDate: endIso });
      message.success('事件时间已更新');
    } catch (e) {
      message.error((e as Error).message || '更新时间失败');
      info.revert();
    }
  }

  onMounted(() => {
    if (!calendarEl.value) return;
    const now = new Date();
    monthValue.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    // 先占住当前月份，避免首次 datesSet 与 loadInitialWindow 重复请求
    loadedKey = monthKey(now.getFullYear(), now.getMonth() + 1);

    calendarApi = new Calendar(calendarEl.value, {
      plugins: [dayGridPlugin, timeGridPlugin, multiMonthPlugin, interactionPlugin],
      initialView: 'dayGridMonth',
      contentHeight: 700,
      // 不把行高撑满固定高度：multiMonth 会把 clientHeight 传给每个月，行会被拉成 100px 以上
      expandRows: false,
      selectMirror: true,
      themeSystem: 'standard',
      headerToolbar: {
        left: 'prev,next today',
        center: 'title',
        right: 'seasonBtn,dayGridMonth,timeGridWeek,timeGridDay',
      },
      // Season 用自定义按钮：切换视图后把 currentDate 设到「上个月」，
      // 让三个月的区间以今天所在月为中间：上月 ~ 本月 ~ 下月（如 12 月进入 = November 2026 ~ January 2027）
      customButtons: {
        seasonBtn: {
          text: 'season',
          click: () => {
            const now = new Date();
            calendarApi?.changeView('season');
            calendarApi?.gotoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
          },
        },
      },
      // 三个月视图（Season）：连续三个月，翻页一次走三个月，不会退化成整年
      views: {
        season: {
          // 竖排三个月：每个月一个完整小日历，标题在月首（Season 的「三个月」观感）
          type: 'multiMonth',
          duration: { months: SEASON_MONTHS },
          // 3 栏并排时每月只有 244px，事件标题全变「+n 更多」，所以竖排
          multiMonthMaxColumns: 1,
          // Season 每个月只显示本月日期：前后月拿来占位的格子留空（否则 11 月尾会冒出 12/1~12/5，
          // 同一日期在两本月表里各出现一次，跨月拖选会重复命中、也不好看）。
          // 只影响 season，month/week/day 保持原样。
          showNonCurrentDates: false,
          // multiMonth 的每月高度 = 月宽 / aspectRatio（跟 clientHeight 无关），
          // 默认比例下每个月被拉成 600px；调到 3 让每个月约 240px，三个月能一屏看完（略超出时会出现滚动条）
          aspectRatio: 3,
          titleFormat: seasonTitle,
        },
      },
      editable: true,
      selectable: true,
      events: [],
      select: openCreate,
      eventClick: openDetail,
      eventDrop: onEventDrop,
      datesSet: (arg) => {
        // 工具栏每次重绘都会丢掉自定义 title，这里补回来
        syncSeasonButtonTitle();
        // 点击 prev/next/today 走这里：同步月份选择器并重新按可见月份拉数据
        const year = arg.view.currentStart.getFullYear();
        const month = arg.view.currentStart.getMonth() + 1;
        // 自定义视图 type 用的是视图名 'season'，不是底层 'multiMonth'，两种都要认
        const viewSpecType = (arg.view as any).viewSpec?.type;
        const isSeason = arg.view.type === 'multiMonth' || arg.view.type === 'season' || viewSpecType === 'multiMonth';
        // Season 用 auto，三个月整体撑开、由页面滚动（.fc-multimonth 的 overflow 在 less 里放成 visible，
        // 这样星期行的 sticky 才能挂到外层真正的滚动容器上）；离开 Season 恢复 700
        if (isSeason !== seasonAutoHeight) {
          seasonAutoHeight = isSeason;
          calendarApi?.setOption('contentHeight', isSeason ? 'auto' : 700);
        }
        // Season 用自定义跨月拖选（多张月表格，原生 select 跨不过月），其余视图保留原生 select。
        // 放在 setTimeout 里执行：datesSet 回调期间直接 setOption 会被渲染事务吞掉，切回 month 时
        // 原生 selectable 就恢复不了。
        const wantNativeSelect = !isSeason;
        if (wantNativeSelect !== nativeSelectable) {
          nativeSelectable = wantNativeSelect;
          setTimeout(() => calendarApi?.setOption('selectable', wantNativeSelect), 0);
        }
        // Season 的第一个月是「上月」，月份选择器要显示中间那个月（今天所在月），不能显示成上月一号
        const cursor = isSeason ? new Date(year, month + 1 - 1, 1) : arg.view.currentStart;
        monthValue.value = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
        if (isSeason) {
          loadSeason(year, month);
          // 进入/翻页后把滚动条落在「今天」所在月份（今天不在范围内时函数内部会跳过）
          setTimeout(() => {
            syncSeasonHarness();
            scrollSeasonToToday();
          }, 0);
        } else {
          syncSeasonHarness();
          loadMonth(year, month);
        }
        syncSeasonButtonTitle();
      },
    });
    calendarApi.render();

    // Season 的跨月拖选（pointer 事件挂在画布上，move/up 挂 document 以免拖出画布丢尾）
    calendarEl.value.addEventListener('pointerdown', onSeasonPointerDown, true);
    document.addEventListener('pointermove', onSeasonPointerMove);
    document.addEventListener('pointerup', onSeasonPointerUp);
    document.addEventListener('pointercancel', onSeasonPointerUp);

    // Season 顶部星期条靠 JS 定位，任何滚动（window / 容器 / capture）和缩放都要重算
    document.addEventListener('scroll', scheduleWeekBarUpdate, { capture: true, passive: true });
    window.addEventListener('resize', scheduleWeekBarUpdate);

    // 首屏事件不依赖 datesSet，主动拉一次（同时生成未来 3 天提醒）
    loadInitialWindow();
  });

  onBeforeUnmount(() => {
    calendarEl.value?.removeEventListener('pointerdown', onSeasonPointerDown, true);
    document.removeEventListener('pointermove', onSeasonPointerMove);
    document.removeEventListener('pointerup', onSeasonPointerUp);
    document.removeEventListener('pointercancel', onSeasonPointerUp);
    document.removeEventListener('scroll', scheduleWeekBarUpdate, { capture: true } as EventListenerOptions);
    window.removeEventListener('resize', scheduleWeekBarUpdate);
    if (weekBarFrame) window.cancelAnimationFrame(weekBarFrame);
    calendarApi?.destroy();
  });
</script>

<style lang="less">
  @import url('./calendar.less');
</style>