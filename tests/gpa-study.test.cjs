'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../gpa-la-ban/assets/js/core.js');
const nhip = require('../nhip-hoc/assets/js/core.js');

test('03.1 tương thích v1: môn cũ nhận trường mới mặc định, vẫn tính GPA như trước', () => {
  const state = core.normalizeState({
    courses: [
      { name: 'Giải tích', credits: 3, grade: 'A' },
      { name: 'Vật lý', credits: 2, grade: 'B+' }
    ],
    planned: [{ name: 'Anh văn', credits: 2, grade: null }],
    target: 3.5
  });
  assert.equal(state.courses[0].semester, '');
  assert.equal(state.courses[0].examDate, null);
  assert.deepEqual(state.courses[0].components, []);
  assert.equal(state.courses[0].grade, 'A');
  assert.deepEqual(state.scenarios, []);
  assert.deepEqual(state.studyGoals, []);

  const result = core.analyze(state);
  assert.equal(Math.round(result.currentGpa * 100) / 100, 3.8);
});

test('03.2 điểm thành phần đủ trọng số suy ra điểm chữ; thiếu điểm vẫn giữ môn', () => {
  const state = core.normalizeState({
    courses: [
      {
        id: 'm1', name: 'Giải tích', credits: 3, semester: 'HK1 2026-27',
        examDate: '2026-12-28',
        components: [
          { name: 'Giữa kỳ', weight: 40, score: 8 },
          { name: 'Thi cuối kỳ', weight: 60, score: 9, isExam: true }
        ]
      },
      {
        id: 'm2', name: 'Vật lý', credits: 2, semester: 'HK1 2026-27',
        components: [{ name: 'Giữa kỳ', weight: 40, score: 7 }]
      }
    ],
    target: 3.5
  });

  // (8*40 + 9*60) / 100 = 8.6 -> A
  assert.equal(state.courses[0].grade, 'A');
  assert.equal(state.courses[0].derived, true);
  assert.equal(state.courses[0].examDate, '2026-12-28');

  // Môn chưa đủ điểm thành phần và chưa có điểm chữ: vẫn còn trong hồ sơ.
  assert.equal(state.courses[1].grade, null);
  assert.equal(state.courses.length, 2);

  // analyze chỉ tính môn đã có điểm chữ.
  const result = core.analyze(state);
  assert.equal(result.currentGpa, 4);

  assert.equal(core.letterFromScore10(8.5), 'A');
  assert.equal(core.letterFromScore10(7.4), 'B');
  assert.equal(core.letterFromScore10(3.9), 'F');
});

test('03.2 validateCourse chặn trọng số sai, điểm ngoài thang, tổng trọng số > 100', () => {
  const base = { name: 'Môn X', credits: 3, grade: 'B' };
  assert.equal(core.validateCourse(Object.assign({}, base, {
    components: [{ name: 'A', weight: 0, score: 5 }]
  })).ok, false);
  assert.equal(core.validateCourse(Object.assign({}, base, {
    components: [{ name: 'A', weight: 50, score: 11 }]
  })).ok, false);
  assert.equal(core.validateCourse(Object.assign({}, base, {
    components: [
      { name: 'A', weight: 60, score: 5 },
      { name: 'B', weight: 50, score: 6 }
    ]
  })).ok, false);
  assert.equal(core.validateCourse(Object.assign({}, base, {
    examDate: '2026-02-30'
  })).ok, false);
  assert.equal(core.validateCourse(base).ok, true);
});

test('03.3 điểm thi tối thiểu cần đạt cho phần trọng số còn lại', () => {
  const course = {
    components: [
      { name: 'Giữa kỳ', weight: 40, score: 8 },
      { name: 'Thi cuối kỳ', weight: 60, score: null, isExam: true }
    ]
  };
  const req = core.requiredRemainingScore(course, 8.5);
  // (8.5*100 - 8*40) / 60 = 8.8333...
  assert.ok(Math.abs(req.required - (530 / 60)) < 1e-9);
  assert.equal(req.singleUnscored, 'Thi cuối kỳ');
  assert.equal(req.feasible, true);
  assert.equal(req.assured, false);

  const impossible = core.requiredRemainingScore(course, 10);
  assert.equal(impossible.feasible, false);

  const assured = core.requiredRemainingScore(course, 3);
  assert.equal(assured.assured, true);

  assert.equal(core.requiredRemainingScore(course, 11), null);
  assert.equal(core.requiredRemainingScore({ components: [{ name: 'A', weight: 100, score: 9 }] }, 8), null);
});

test('semesterStats gom theo học kỳ kèm lũy kế, môn chưa điểm không vào GPA', () => {
  const stats = core.semesterStats([
    { name: 'A', credits: 3, grade: 'A', semester: 'HK1' },
    { name: 'B', credits: 2, grade: 'B+', semester: 'HK1' },
    { name: 'C', credits: 3, grade: 'B', semester: 'HK2' },
    { name: 'D', credits: 2, grade: null, semester: 'HK2', components: [{ name: 'GK', weight: 50, score: 7 }] },
    { name: 'E', credits: 1, grade: 'C', semester: '' }
  ]);
  assert.deepEqual(stats.map((s) => s.semester), ['HK1', 'HK2', '']);
  assert.equal(Math.round(stats[0].gpa * 100) / 100, 3.8);
  assert.equal(stats[1].graded, 1);
  assert.equal(stats[1].total, 2);
  assert.equal(Math.round(stats[1].cumulativeGpa * 100) / 100, 3.5);
});

test('kịch bản GPA: tạo bằng makeScenario, lọc dữ liệu hỏng khi normalize', () => {
  const scenario = core.makeScenario({
    name: 'Nếu thi tốt',
    target: 3.6,
    courses: [{ name: 'Giải tích', credits: 3, grade: 'A' }],
    planned: [{ name: 'Anh văn', credits: 2, grade: 'B+' }]
  }, 'sc1');
  assert.equal(scenario.id, 'sc1');
  assert.equal(scenario.target, 3.6);

  assert.equal(core.makeScenario({ name: '', target: 3.6 }, 'x'), null);

  const state = core.normalizeState({
    courses: [], planned: [], target: 3.5,
    scenarios: [
      scenario,
      { id: 'sc1', name: 'Trùng id', target: 3.0 },
      { id: 'bad', name: 'Sai target', target: 9 }
    ],
    studyGoals: [
      { courseId: 'm1', minutes: 300 },
      { courseId: 'm1', minutes: 100 },
      { courseId: '', minutes: 10 },
      { courseId: 'm2', minutes: -5 }
    ]
  });
  assert.equal(state.scenarios.length, 1);
  assert.deepEqual(state.studyGoals, [{ courseId: 'm1', minutes: 300 }]);
});

test('03.6 daysUntil cho đếm ngược ngày thi', () => {
  assert.equal(core.daysUntil('2026-12-28', '2026-12-21'), 7);
  assert.equal(core.daysUntil('2026-12-21', '2026-12-21'), 0);
  assert.equal(core.daysUntil('2026-12-20', '2026-12-21'), -1);
  assert.equal(core.daysUntil('sai', '2026-12-21'), null);
});

test('03.7 planReviewSessions trải chương đều từ hôm nay tới trước ngày thi', () => {
  const plan = core.planReviewSessions({
    subject: 'Giải tích',
    chapters: ['Chương 1', 'Chương 2', 'Chương 3'],
    today: '2026-12-21',
    examDate: '2026-12-28',
    estimate: 2
  });
  assert.deepEqual(plan.map((p) => p.scheduledDay), ['2026-12-21', '2026-12-23', '2026-12-25']);
  assert.ok(plan.every((p) => p.dueDay === '2026-12-28' && p.subjectName === 'Giải tích'));
  assert.equal(plan[0].text, 'Giải tích — Ôn: Chương 1');

  assert.deepEqual(core.planReviewSessions({
    subject: 'X', chapters: ['A'], today: '2026-12-28', examDate: '2026-12-28'
  }), [], 'ngày thi hôm nay thì không còn ngày học trước thi');
});

test('03.8+03.12 báo cáo dự kiến so với thực học theo môn', () => {
  const courses = [
    { id: 'm1', name: 'Giải tích', credits: 3, grade: 'A', semester: 'HK1' },
    { id: 'm2', name: 'Vật lý', credits: 2, grade: 'B', semester: 'HK1' }
  ];
  const tasks = [
    { id: 't1', subjectId: 'm1', estimate: 4 },
    { id: 't2', subjectId: 'm1', estimate: 2 },
    { id: 't3', subjectName: 'Vật lý', estimate: 2 },
    { id: 't4', subjectId: 'm2', estimate: 1 }
  ];
  const sessions = [
    { taskId: 't1', minutes: 25 },
    { taskId: 't2', minutes: 25 },
    { taskId: 't3', minutes: 50 }
  ];
  const goals = [{ courseId: 'm1', minutes: 100 }];
  const report = core.subjectStudyReport(courses, tasks, sessions, goals, 25);

  const gt = report.find((r) => r.courseId === 'm1');
  assert.equal(gt.plannedMinutes, 150);
  assert.equal(gt.actualMinutes, 50);
  assert.equal(gt.diffMinutes, -100);
  assert.equal(gt.goalMinutes, 100);
  assert.equal(gt.goalPct, 50);

  const vl = report.find((r) => r.courseId === 'm2');
  // t3 khớp theo tên (50 phút), t4 khớp theo id nhưng chưa có phiên.
  assert.equal(vl.plannedMinutes, 75);
  assert.equal(vl.actualMinutes, 50);
});

test('Nhịp Học giữ subjectId/subjectName liên kết môn khi lưu việc', () => {
  const state = nhip.normalizeState({
    tasks: [{
      id: 'x1', text: 'Giải tích — Ôn: Chương 1', estimate: 2,
      subjectId: 'm1', subjectName: 'Giải tích'
    }]
  });
  assert.equal(state.tasks[0].subjectId, 'm1');
  assert.equal(state.tasks[0].subjectName, 'Giải tích');
});
