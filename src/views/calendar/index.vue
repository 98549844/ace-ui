<template>
  <!-- 弹窗/按钮还原 Bootstrap3，走 naive 的组件主题变量，不再用 !important 覆盖组件内部样式 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-calendar">
    <div class="page-header">
      <h2 class="page-title">
        Full Calendar 6
        <small>›› with draggable and editable events</small>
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

  defineOptions({ name: 'CalendarPage' });

  /**
   * 旧 Ace 用的是 Bootstrap3：弹窗标题 16px/700/#333、边线 #e5e5e5、圆角 4px，
   * 按钮 34px 高、圆角 4px，默认按钮白底 #ccc 边，主按钮 #3276b1（hover #2a6496 / 边框 #285e8e）。
   * 这些全部是 naive 的组件主题变量能表达的，只在本页生效（作用域覆盖）。
   */
  const aceDialogTheme = {
    Card: {
      borderRadius: '4px',
      borderColor: '#e5e5e5',
      titleTextColor: '#333',
      titleFontWeight: '700',
      titleFontSizeSmall: '16px',
      titleFontSizeMedium: '16px',
      titleFontSizeLarge: '16px',
      titleFontSizeHuge: '16px',
    },
    Button: {
      borderRadiusMedium: '4px',
      // 默认按钮（取消 / today 等）
      color: '#fff',
      colorHover: '#f5f5f5',
      colorPressed: '#ebebeb',
      border: '1px solid #ccc',
      borderHover: '1px solid #adadad',
      borderPressed: '1px solid #adadad',
      textColor: '#333',
      textColorHover: '#333',
      textColorPressed: '#333',
      // 主按钮（确定 / 保存）
      colorPrimary: '#3276b1',
      colorHoverPrimary: '#2a6496',
      colorPressedPrimary: '#285e8e',
      borderPrimary: '1px solid #285e8e',
      borderHoverPrimary: '1px solid #285e8e',
      borderPressedPrimary: '1px solid #285e8e',
      textColorPrimary: '#fff',
      textColorHoverPrimary: '#fff',
      textColorPressedPrimary: '#fff',
    },
  };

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
  // Season 视图需要整三个月完整展示（不给内部滚动条），用 contentHeight 动态切换
  let seasonAutoHeight = false;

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
    const scroller = (el.querySelector('.fc-multimonth') || el.querySelector('.fc-scroller')) as HTMLElement | null;
    if (!scroller) return;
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
    const monthEl = scroller.querySelector(`.fc-multimonth-month[data-date="${key}"]`) as HTMLElement | null;
    if (!monthEl) return;
    const scRect = scroller.getBoundingClientRect();
    const mRect = monthEl.getBoundingClientRect();
    // 今天这个月已经完整在视口里（比如 Season 是「上月~下月」，三个月本来就都看得到）就不动滚动条
    if (mRect.top >= scRect.top && mRect.bottom <= scRect.bottom) return;
    // offsetTop 的参照物是最近的定位祖先，不一定是滚动容器，用 rect 差值算更稳
    const delta = mRect.top - scRect.top;
    scroller.scrollTop = Math.max(0, scroller.scrollTop + delta - 8);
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
        // Season 下放开内容高度，让三个月整体撑开、不出现内部滚动条；离开 Season 恢复 700
        if (isSeason !== seasonAutoHeight) {
          seasonAutoHeight = isSeason;
          calendarApi?.setOption('contentHeight', isSeason ? 'auto' : 700);
        }
        // Season 的第一个月是「上月」，月份选择器要显示中间那个月（今天所在月），不能显示成上月一号
        const cursor = isSeason ? new Date(year, month + 1 - 1, 1) : arg.view.currentStart;
        monthValue.value = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
        if (isSeason) {
          loadSeason(year, month);
          // 进入/翻页后把滚动条落在「今天」所在月份（今天不在范围内时函数内部会跳过）
          setTimeout(scrollSeasonToToday, 0);
        } else {
          loadMonth(year, month);
        }
        syncSeasonButtonTitle();
      },
    });
    calendarApi.render();

    // 首屏事件不依赖 datesSet，主动拉一次（同时生成未来 3 天提醒）
    loadInitialWindow();
  });

  onBeforeUnmount(() => {
    calendarApi?.destroy();
  });
</script>

<style lang="less">
  @import url('./calendar.less');
</style>
