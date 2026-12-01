import { describe, expect, it, vi } from 'vitest';
import {
  buildCalendarDays,
  buildCalendarGridTemplateRows,
  CALENDAR_ACTIVE_WEEK_ROW_SIZE,
  CALENDAR_EMPTY_WEEK_ROW_SIZE,
  CALENDAR_PAST_WEEK_ROW_SIZE,
  CALENDAR_SINGLE_TASK_WEEK_ROW_SIZE,
  getTasksForCalendarDay
} from '../src/calendar.js';
import { CalendarView } from '../src/CalendarView.jsx';

function findElement(node, predicate) {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (predicate(node)) {
    return node;
  }

  const children = Array.isArray(node.props?.children) ? node.props.children : [node.props?.children];
  for (const child of children) {
    if (Array.isArray(child)) {
      for (const nestedChild of child) {
        const match = findElement(nestedChild, predicate);
        if (match) return match;
      }
      continue;
    }
    const match = findElement(child, predicate);
    if (match) return match;
  }
  return null;
}

describe('calendar view', () => {
  it('shows all and current task type scope controls', () => {
    const onScopeChange = vi.fn();
    const view = CalendarView({
      tasks: [],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange: vi.fn(),
      scope: 'all',
      onScopeChange
    });
    const allButton = findElement(view, (element) => element.props?.children === '查看所有');
    const currentButton = findElement(view, (element) => element.props?.children === '查看当前');

    expect(allButton.props['aria-pressed']).toBe(true);
    expect(currentButton.props['aria-pressed']).toBe(false);
    currentButton.props.onClick();
    expect(onScopeChange).toHaveBeenCalledWith('current');
  });

  it('builds a six-week Monday-first grid for the selected month', () => {
    const days = buildCalendarDays(new Date(2026, 6, 1));

    expect(days).toHaveLength(42);
    expect(days[0].dateKey).toBe('2026-06-29');
    expect(days[41].dateKey).toBe('2026-08-09');
    expect(days.filter((day) => day.isCurrentMonth)).toHaveLength(31);
  });

  it('shows a task on every day in its inclusive date range', () => {
    const tasks = [
      {
        id: 1,
        title: '跨天任务',
        startTime: '2026-07-03T09:00',
        endTime: '2026-07-05T18:00'
      },
      {
        id: 2,
        title: '当天任务',
        startTime: '2026-07-05T10:00',
        endTime: '2026-07-05T11:00'
      },
      { id: 3, title: '未安排任务', startTime: '', endTime: '' }
    ];

    expect(getTasksForCalendarDay(tasks, '2026-07-04').map((task) => task.id)).toEqual([1]);
    expect(getTasksForCalendarDay(tasks, '2026-07-05').map((task) => task.id)).toEqual([1, 2]);
    expect(getTasksForCalendarDay(tasks, '2026-07-06')).toEqual([]);
  });

  it('opens the clicked calendar task in the details layer', () => {
    const task = {
      id: 8,
      title: '准备周会',
      startTime: '2026-07-17T09:00',
      endTime: '2026-07-17T10:00',
      status: 'todo'
    };
    const onOpenTask = vi.fn();
    const view = CalendarView({
      tasks: [task],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask
    });
    const calendarTask = findElement(
      view,
      (element) => typeof element.type === 'function' && element.type.name === 'CalendarTaskButton'
    );
    const taskButton = calendarTask.type(calendarTask.props);

    expect(taskButton.props['aria-label']).toContain('查看任务详情');
    taskButton.props.onClick();
    expect(onOpenTask).toHaveBeenCalledWith(task);
  });

  it('hides canceled tasks from the calendar', () => {
    const tasks = [
      {
        id: 8,
        title: '保留在日历中的任务',
        startTime: '2026-07-17T09:00',
        endTime: '2026-07-17T10:00',
        status: 'todo'
      },
      {
        id: 9,
        title: '已取消的定时任务',
        startTime: '2026-07-17T11:00',
        endTime: '2026-07-17T12:00',
        status: 'canceled'
      },
      {
        id: 10,
        title: '已取消的未安排任务',
        startTime: '',
        endTime: '',
        status: 'canceled'
      }
    ];
    const view = CalendarView({
      tasks,
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange: vi.fn()
    });
    const calendarDay = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '7月17日，1个任务'
    );
    const canceledTask = findElement(
      view,
      (element) => element.props?.['aria-label'] === '查看任务详情：已取消的定时任务'
    );
    const unscheduledSection = findElement(
      view,
      (element) => String(element.props?.children || '').includes('未安排 ·')
    );

    expect(calendarDay).not.toBeNull();
    expect(canceledTask).toBeNull();
    expect(unscheduledSection).toBeNull();
  });

  it('starts a new task for the double-clicked calendar date', () => {
    const onCreateTask = vi.fn();
    const view = CalendarView({
      tasks: [],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask
    });
    const calendarDay = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '7月17日，0个任务'
    );

    calendarDay.props.onDoubleClick();

    expect(onCreateTask).toHaveBeenCalledTimes(1);
    expect(onCreateTask.mock.calls[0][0]).toEqual(new Date(2026, 6, 17));
  });

  it('expands a calendar date from its top-right control and can collapse it again', () => {
    const onExpandedDateChange = vi.fn();
    const baseProps = {
      tasks: [],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange
    };
    const monthView = CalendarView(baseProps);
    const expandButton = findElement(
      monthView,
      (element) => element.props?.['aria-label'] === '放大查看7月17日'
    );

    expect(expandButton).not.toBeNull();
    expandButton.props.onClick({ stopPropagation: vi.fn() });
    expect(onExpandedDateChange).toHaveBeenCalledWith('2026-07-17');

    const expandedView = CalendarView({ ...baseProps, expandedDateKey: '2026-07-17' });
    const expandedDay = findElement(
      expandedView,
      (element) => element.props?.['aria-label'] === '7月17日放大视图，0个任务'
    );
    const collapseButton = findElement(
      expandedView,
      (element) => element.props?.['aria-label'] === '收起7月17日'
    );

    expect(expandedDay).not.toBeNull();
    expect(collapseButton).not.toBeNull();
    collapseButton.props.onClick();
    expect(onExpandedDateChange).toHaveBeenLastCalledWith(null);
  });

  it('marks holidays in red and make-up workdays in gray', () => {
    const view = CalendarView({
      tasks: [],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange: vi.fn(),
      holidayByDate: {
        '2026-07-17': { name: '测试节', isOffDay: true },
        '2026-07-18': { name: '国庆节', isOffDay: false }
      }
    });
    const holidayCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '7月17日，测试节，0个任务'
    );
    const workdayCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '7月18日，调休上班，0个任务'
    );

    expect(holidayCell).not.toBeNull();
    expect(workdayCell).not.toBeNull();

    const holidayNumber = findElement(
      holidayCell,
      (element) => element.props?.className === 'calendar-day-number holiday'
    );
    const holidayLabel = findElement(
      holidayCell,
      (element) => element.props?.className === 'calendar-holiday-label holiday'
    );
    expect(holidayNumber).not.toBeNull();
    expect(holidayLabel.props.children).toBe('测试节');
    expect(holidayLabel.props.title).toBe('测试节');

    const workdayNumber = findElement(
      workdayCell,
      (element) => element.props?.className === 'calendar-day-number'
    );
    const workdayLabel = findElement(
      workdayCell,
      (element) => element.props?.className === 'calendar-holiday-label workday'
    );
    expect(workdayNumber).not.toBeNull();
    expect(workdayLabel.props.children).toBe('调休上班');
    expect(workdayLabel.props.title).toBe('国庆节调休上班');
  });

  it('shows the holiday name in the expanded day header', () => {
    const view = CalendarView({
      tasks: [],
      currentMonth: new Date(2026, 6, 1),
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      expandedDateKey: '2026-07-17',
      onExpandedDateChange: vi.fn(),
      holidayByDate: {
        '2026-07-17': { name: '测试节', isOffDay: true }
      }
    });
    const holidayChip = findElement(
      view,
      (element) => element.props?.className === 'calendar-expanded-holiday holiday'
    );

    expect(holidayChip).not.toBeNull();
    expect(holidayChip.props.children).toBe('测试节');
  });

  it('compacts past weeks in the current month while giving remaining weeks more height', () => {
    const currentMonth = new Date(2026, 10, 1);
    const today = new Date(2026, 10, 26);
    const days = buildCalendarDays(currentMonth);

    expect(buildCalendarGridTemplateRows(days, currentMonth, today)).toBe(
      [
        '32px',
        CALENDAR_PAST_WEEK_ROW_SIZE,
        CALENDAR_PAST_WEEK_ROW_SIZE,
        CALENDAR_PAST_WEEK_ROW_SIZE,
        CALENDAR_PAST_WEEK_ROW_SIZE,
        CALENDAR_ACTIVE_WEEK_ROW_SIZE,
        CALENDAR_ACTIVE_WEEK_ROW_SIZE
      ].join(' ')
    );

    const view = CalendarView({
      tasks: [
        { id: 1, title: '本周任务1', startTime: '2026-11-26T09:00', endTime: '2026-11-26T10:00', status: 'todo' },
        { id: 2, title: '本周任务2', startTime: '2026-11-26T14:00', endTime: '2026-11-26T15:00', status: 'todo' },
        { id: 3, title: '下周任务1', startTime: '2026-11-30T09:00', endTime: '2026-11-30T10:00', status: 'todo' },
        { id: 4, title: '下周任务2', startTime: '2026-11-30T14:00', endTime: '2026-11-30T15:00', status: 'todo' }
      ],
      currentMonth,
      today,
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange: vi.fn()
    });
    const grid = findElement(view, (element) => element.props?.role === 'grid');
    const pastWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '11月18日，0个任务'
    );
    const currentWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '11月26日，2个任务'
    );
    const futureWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '11月30日，2个任务'
    );

    expect(grid.props.style.gridTemplateRows).toBe(
      `32px ${CALENDAR_PAST_WEEK_ROW_SIZE} ${CALENDAR_PAST_WEEK_ROW_SIZE} ${CALENDAR_PAST_WEEK_ROW_SIZE} ${CALENDAR_PAST_WEEK_ROW_SIZE} ${CALENDAR_ACTIVE_WEEK_ROW_SIZE} ${CALENDAR_ACTIVE_WEEK_ROW_SIZE}`
    );
    expect(pastWeekCell.props.className).toContain('past-week');
    expect(pastWeekCell.props.className).toContain('compact-week');
    expect(currentWeekCell.props.className).not.toContain('past-week');
    expect(currentWeekCell.props.className).not.toContain('compact-week');
    expect(futureWeekCell.props.className).not.toContain('past-week');
    expect(futureWeekCell.props.className).not.toContain('compact-week');
  });

  it('compacts weeks with no tasks or at most one task per day', () => {
    const nextMonth = new Date(2026, 11, 1); // Dec 2026: week 1 starts Nov 30
    const today = new Date(2026, 10, 26);
    const tasks = [
      // Week 1 (Nov 30 - Dec 6): 0 visible tasks (1 canceled task ignored)
      { id: 1, title: '已取消任务', startTime: '2026-12-01T09:00', endTime: '2026-12-01T10:00', status: 'canceled' },
      // Week 2 (Dec 7 - Dec 13): at most 1 task per day (including multi-day task on Dec 8-9)
      { id: 2, title: '周一任务', startTime: '2026-12-07T09:00', endTime: '2026-12-07T10:00', status: 'todo' },
      { id: 3, title: '跨两天任务', startTime: '2026-12-08T09:00', endTime: '2026-12-09T18:00', status: 'in_progress' },
      // Week 3 (Dec 14 - Dec 20): 2 tasks on Dec 15 -> active row height
      { id: 4, title: '周二早会', startTime: '2026-12-15T09:00', endTime: '2026-12-15T10:00', status: 'todo' },
      { id: 5, title: '周二评审', startTime: '2026-12-15T14:00', endTime: '2026-12-15T15:00', status: 'todo' },
      // Week 4 (Dec 21 - Dec 27): 0 tasks -> empty row height
      // Week 5 (Dec 28 - Jan 3): 1 task on Dec 31 -> single-task row height
      { id: 6, title: '年底总结', startTime: '2026-12-31T16:00', endTime: '2026-12-31T17:00', status: 'todo' }
      // Week 6 (Jan 4 - Jan 10): 0 tasks -> empty row height
    ];

    const view = CalendarView({
      tasks,
      currentMonth: nextMonth,
      today,
      onMonthChange: vi.fn(),
      onOpenTask: vi.fn(),
      onCreateTask: vi.fn(),
      onExpandedDateChange: vi.fn()
    });
    const grid = findElement(view, (element) => element.props?.role === 'grid');
    const emptyWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '12月1日，0个任务'
    );
    const singleTaskWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '12月8日，1个任务'
    );
    const busyWeekCell = findElement(
      view,
      (element) => element.props?.role === 'gridcell' && element.props?.['aria-label'] === '12月15日，2个任务'
    );

    expect(grid.props.style.gridTemplateRows).toBe(
      [
        '32px',
        CALENDAR_EMPTY_WEEK_ROW_SIZE,
        CALENDAR_SINGLE_TASK_WEEK_ROW_SIZE,
        CALENDAR_ACTIVE_WEEK_ROW_SIZE,
        CALENDAR_EMPTY_WEEK_ROW_SIZE,
        CALENDAR_SINGLE_TASK_WEEK_ROW_SIZE,
        CALENDAR_EMPTY_WEEK_ROW_SIZE
      ].join(' ')
    );
    expect(emptyWeekCell.props.className).toContain('compact-week');
    expect(emptyWeekCell.props.className).not.toContain('past-week');
    expect(singleTaskWeekCell.props.className).toContain('compact-week');
    expect(singleTaskWeekCell.props.className).not.toContain('past-week');
    expect(busyWeekCell.props.className).not.toContain('compact-week');
  });

  it('keeps equal week heights for non-current months and the first week of the current month', () => {
    const today = new Date(2026, 10, 26);
    const previousMonth = new Date(2026, 9, 1);
    const nextMonth = new Date(2026, 11, 1);
    const firstWeekToday = new Date(2026, 10, 1);
    const currentMonth = new Date(2026, 10, 1);

    expect(buildCalendarGridTemplateRows(buildCalendarDays(previousMonth), previousMonth, today)).toBe(
      '32px repeat(6, minmax(0, 1fr))'
    );
    expect(buildCalendarGridTemplateRows(buildCalendarDays(nextMonth), nextMonth, today)).toBe(
      '32px repeat(6, minmax(0, 1fr))'
    );
    expect(
      buildCalendarGridTemplateRows(buildCalendarDays(currentMonth), currentMonth, firstWeekToday)
    ).toBe('32px repeat(6, minmax(0, 1fr))');
  });
});
