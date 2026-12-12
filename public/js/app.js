(function () {
  const api = window.PortalApi;
  const pubView = window.PortalPublicView;
  const stuView = window.PortalStudentView;
  const facView = window.PortalFacultyView;

  const state = {
    coursePayload: null,
    user: null,
    studentData: null,
    studentLevelPayload: null,
    facultyPayload: null,
    facultyStudentDetail: null,
    facultyLevelProblems: {},
    teachersList: [],
    pendingLevelRedirect: null,
    loginError: '',
    facultyFilter: {
      search: '',
      statusFilter: '',
      sortKey: 'name',
      sortDir: 'asc'
    }
  };

  function themeToggleButtonHtml() {
    const isDark = window.PortalTheme && window.PortalTheme.getTheme() === 'dark';
    const nextLabel = isDark ? '&#9728; Bright' : '&#9790; Dark';
    const ariaLabel = isDark
      ? 'Current theme: Dark. Switch to Bright theme'
      : 'Current theme: Bright. Switch to Dark theme';
    return `<button type="button" id="theme-toggle-btn" class="btn btn-sm btn-header-ghost" aria-pressed="${isDark ? 'true' : 'false'}" aria-label="${ariaLabel}">${nextLabel}</button>`;
  }

  function bindThemeToggle() {
    const btn = document.getElementById('theme-toggle-btn');
    if (!btn || !window.PortalTheme) return;
    btn.addEventListener('click', () => {
      window.PortalTheme.toggleTheme();
      renderHeaderNav();
    });
  }

  function renderHeaderNav() {
    const nav = document.getElementById('header-nav');
    if (!nav) return;

    const themeBtnHtml = themeToggleButtonHtml();

    if (!state.user) {
      nav.innerHTML = `
        <a href="#/" class="btn btn-sm btn-header-ghost">Overview</a>
        ${themeBtnHtml}
        <a href="#/login" class="btn btn-sm btn-header-ghost">Sign In</a>
        <a href="#/register" class="btn btn-sm btn-primary">Get Started</a>
      `;
      bindThemeToggle();
      return;
    }

    const dashHref = state.user.role === 'faculty' ? '#/faculty' : '#/student';
    const roleLabel = state.user.role === 'faculty' ? 'Faculty' : 'Student';
    nav.innerHTML = `
      <a href="#/" class="btn btn-sm btn-header-ghost">Overview</a>
      <a href="${dashHref}" class="btn btn-sm btn-header-ghost">${state.user.role === 'faculty' ? 'Dashboard' : 'Quest Map'}</a>
      <span class="nav-user-badge">${api.escapeHtml(state.user.name)} (${roleLabel})</span>
      ${themeBtnHtml}
      <button type="button" id="logout-btn" class="btn btn-sm btn-primary">Logout</button>
    `;

    bindThemeToggle();

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await api.logout();
        } catch (_e) {
          // Ignore transient logout error
        }
        state.user = null;
        state.studentData = null;
        state.studentLevelPayload = null;
        state.facultyPayload = null;
        state.facultyStudentDetail = null;
        state.facultyLevelProblems = {};
        state.teachersList = [];
        state.pendingLevelRedirect = null;
        navigate('#/');
      });
    }
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      renderRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function bindHomeOrLoginEvents() {
    document.querySelectorAll('[data-roadmap-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.getAttribute('data-roadmap-level'));
        if (!state.user) {
          state.pendingLevelRedirect = lvl;
          navigate('#/login');
          return;
        }
        if (state.user.role === 'faculty') {
          navigate('#/faculty');
        } else {
          navigate(`#/student/level/${lvl}`);
        }
      });
    });

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        try {
          const res = await api.login(email, password);
          state.user = res.user;
          state.loginError = '';
          const targetLvl = state.pendingLevelRedirect;
          state.pendingLevelRedirect = null;
          if (res.user.role === 'faculty') {
            navigate('#/faculty');
          } else if (targetLvl) {
            navigate(`#/student/level/${targetLvl}`);
          } else {
            navigate('#/student');
          }
        } catch (err) {
          state.loginError = err.message;
          renderRoute();
        }
      });
    }

    const registerForm = document.getElementById('register-form');
    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('register-name').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        try {
          const res = await api.register(name, email, password);
          state.user = res.user;
          state.loginError = '';
          const targetLvl = state.pendingLevelRedirect;
          state.pendingLevelRedirect = null;
          api.showToast(`Welcome, ${res.user.name}!`);
          navigate(targetLvl ? `#/student/level/${targetLvl}` : '#/student');
        } catch (err) {
          state.loginError = err.message;
          renderRoute();
        }
      });
    }
  }

  function bindStudentEvents() {
    document.querySelectorAll('[data-open-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.getAttribute('data-open-level'));
        navigate(`#/student/level/${lvl}`);
      });
    });

    document.querySelectorAll('[data-toggle-unlock-all]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const all = btn.getAttribute('data-toggle-unlock-all') === 'true';
        try {
          state.studentData = await api.unlockStudentLevels(state.user.id, { all });
          if (state.studentLevelPayload) {
            state.studentLevelPayload = await api.getStudentLevel(
              state.user.id,
              state.studentLevelPayload.level.level
            );
          }
          api.showToast(
            all ? 'All 10 levels unlocked.' : 'Lecture-based level locking restored.'
          );
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-unlock-single]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const lvl = Number(btn.getAttribute('data-unlock-single'));
        try {
          state.studentData = await api.unlockStudentLevels(state.user.id, { level: lvl });
          state.studentLevelPayload = await api.getStudentLevel(state.user.id, lvl);
          api.showToast(`Level ${lvl} unlocked.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.getAttribute('data-copy-code');
        const el = document.getElementById(targetId);
        if (!el) return;
        const text = el.textContent || '';
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          }
          const orig = btn.textContent;
          btn.textContent = 'Copied';
          setTimeout(() => {
            btn.textContent = orig;
          }, 1500);
        } catch (_e) {
          api.showToast('Copy failed. Select and copy manually.', true);
        }
      });
    });

    document.querySelectorAll('[data-load-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-load-template');
        const textarea = document.getElementById(targetId);
        if (!textarea || textarea.disabled) return;
        textarea.value =
          '#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n';
        textarea.focus();
      });
    });

    document.querySelectorAll('[data-outcome-toggle]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        const outcomeId = cb.getAttribute('data-outcome-toggle');
        try {
          state.studentData = await api.toggleOutcome(state.user.id, outcomeId, cb.checked);
          api.showToast('Learning outcome updated.');
          renderRoute(false);
        } catch (err) {
          cb.checked = !cb.checked;
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('.problem-submit-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const problemId = form.getAttribute('data-problem-id');
        const type = form.getAttribute('data-problem-type');
        let answer = '';
        if (type === 'mc') {
          const checked = form.querySelector(`input[name="ans_${problemId}"]:checked`);
          if (!checked) {
            api.showToast('Please select an option first.', true);
            return;
          }
          answer = checked.value;
        } else {
          const input = form.querySelector(`[name="answer"]`);
          answer = input ? input.value : '';
          if (!answer.trim()) {
            api.showToast('Please enter an answer first.', true);
            return;
          }
        }

        try {
          const res = await api.submitProblem(state.user.id, problemId, answer);
          state.studentData = { cohort: res.cohort, student: res.student, progress: res.progress };

          if (res.correct) {
            state.studentLevelPayload = await api.getStudentLevel(
              state.user.id,
              res.problem.level
            );
            let msg = `Correct! +${res.xpDelta} XP`;
            if (res.levelCompletedNow) msg += ` · Level ${res.problem.level} Complete!`;
            if (res.nextLevelUnlockedNow) msg += ` · Level ${res.problem.level + 1} Unlocked!`;
            api.showToast(msg);
            renderRoute(false);
          } else {
            const fb = document.getElementById(`feedback_${problemId}`);
            if (fb) {
              fb.innerHTML = `<div class="callout callout-error"><strong>Try again (${res.problem.attempts} tries):</strong> ${api.escapeHtml(res.note)}</div>`;
            }
          }
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-hint-problem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const problemId = btn.getAttribute('data-hint-problem');
        try {
          const res = await api.requestHint(state.user.id, problemId);
          state.studentData = { cohort: res.cohort, student: res.student, progress: res.progress };
          state.studentLevelPayload = await api.getStudentLevel(
            state.user.id,
            res.problem.level
          );
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    const expText = document.getElementById('explanation-text');
    const expCount = document.getElementById('explanation-count');
    if (expText && expCount) {
      expText.addEventListener('input', () => {
        expCount.textContent = `${expText.value.length} / 1500 characters`;
      });
    }

    const expForm = document.getElementById('explanation-form');
    if (expForm) {
      expForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const lvl = Number(expForm.getAttribute('data-level'));
        const text = document.getElementById('explanation-text').value;
        try {
          state.studentData = await api.saveExplanation(state.user.id, lvl, text);
          if (state.studentLevelPayload) {
            state.studentLevelPayload.explanation = text.trim();
          }
          api.showToast('Explanation saved.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }
  }

  function bindFacultyDashboardEvents() {
    const searchInput = document.getElementById('faculty-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.facultyFilter.search = searchInput.value;
        renderRoute(false);
        const restored = document.getElementById('faculty-search');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(restored.value.length, restored.value.length);
        }
      });
    }

    const statusSelect = document.getElementById('faculty-status-filter');
    if (statusSelect) {
      statusSelect.addEventListener('change', () => {
        state.facultyFilter.statusFilter = statusSelect.value;
        renderRoute(false);
      });
    }

    const sortKeySelect = document.getElementById('faculty-sort-key');
    if (sortKeySelect) {
      sortKeySelect.addEventListener('change', () => {
        state.facultyFilter.sortKey = sortKeySelect.value;
        renderRoute(false);
      });
    }

    const sortDirSelect = document.getElementById('faculty-sort-dir');
    if (sortDirSelect) {
      sortDirSelect.addEventListener('change', () => {
        state.facultyFilter.sortDir = sortDirSelect.value;
        renderRoute(false);
      });
    }

    const clearBtn = document.getElementById('clear-faculty-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.facultyFilter.search = '';
        state.facultyFilter.statusFilter = '';
        renderRoute(false);
      });
    }

    const nextLectureBtn = document.getElementById('complete-next-lecture-btn');
    if (nextLectureBtn) {
      nextLectureBtn.addEventListener('click', async () => {
        const nextLvl = Number(nextLectureBtn.getAttribute('data-next-lecture'));
        try {
          state.facultyPayload = await api.updateLectureUnlock(nextLvl, { lectureCompleted: true });
          state.coursePayload = await api.getCourse();
          api.showToast(`Level ${nextLvl} lecture marked delivered.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const unlockAllFacBtn = document.getElementById('unlock-all-lectures-btn');
    if (unlockAllFacBtn) {
      unlockAllFacBtn.addEventListener('click', async () => {
        try {
          state.facultyPayload = await api.unlockAllLectures();
          state.coursePayload = await api.getCourse();
          api.showToast('All 10 levels unlocked for the cohort.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    document.querySelectorAll('[data-toggle-lecture]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const lvl = Number(btn.getAttribute('data-toggle-lecture'));
        const currentlyDelivered = btn.getAttribute('data-lecture-state') === 'true';
        try {
          state.facultyPayload = await api.updateLectureUnlock(lvl, {
            lectureCompleted: !currentlyDelivered
          });
          state.coursePayload = await api.getCourse();
          api.showToast(`Level ${lvl} lecture status updated.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-level-override]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const lvl = Number(sel.getAttribute('data-level-override'));
        try {
          state.facultyPayload = await api.updateLectureUnlock(lvl, { override: sel.value });
          state.coursePayload = await api.getCourse();
          api.showToast(`Level ${lvl} unlock mode updated.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    const pwForm = document.getElementById('change-password-form');
    if (pwForm) {
      pwForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const curPw = document.getElementById('cur-password').value;
        const newPw = document.getElementById('new-password').value;
        try {
          await api.changePassword(curPw, newPw);
          pwForm.reset();
          api.showToast('Teacher password updated.');
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const regTeacherForm = document.getElementById('register-teacher-form');
    if (regTeacherForm) {
      regTeacherForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('teacher-name').value;
        const email = document.getElementById('teacher-email').value;
        const password = document.getElementById('teacher-password').value;
        try {
          const res = await api.registerTeacher(name, email, password);
          state.teachersList = res.teachers || [];
          api.showToast(`Teacher "${res.teacher.name}" registered.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    document.querySelectorAll('[data-remove-teacher]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const teacherId = btn.getAttribute('data-remove-teacher');
        try {
          const res = await api.removeTeacher(teacherId);
          state.teachersList = res.teachers || [];
          api.showToast('Teacher access removed.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });
  }

  function bindFacultyDetailEvents() {
    document.querySelectorAll('[data-faculty-problem]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        const problemId = cb.getAttribute('data-faculty-problem');
        const studentId = cb.getAttribute('data-student-id');
        try {
          state.facultyStudentDetail = await api.facultyToggleProblem(studentId, problemId, cb.checked);
          await loadAllLevelProblemsForStudent(studentId);
          api.showToast('Problem status updated.');
          renderRoute(false);
        } catch (err) {
          cb.checked = !cb.checked;
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-faculty-outcome]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        const outcomeId = cb.getAttribute('data-faculty-outcome');
        const studentId = cb.getAttribute('data-student-id');
        try {
          state.facultyStudentDetail = await api.toggleOutcome(studentId, outcomeId, cb.checked);
          api.showToast('Learning outcome updated.');
          renderRoute(false);
        } catch (err) {
          cb.checked = !cb.checked;
          api.showToast(err.message, true);
        }
      });
    });

    const commentForm = document.getElementById('faculty-comment-form');
    if (commentForm) {
      commentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const studentId = commentForm.getAttribute('data-student-id');
        const textEl = document.getElementById('new-faculty-comment');
        try {
          state.facultyStudentDetail = await api.addComment(studentId, textEl.value);
          api.showToast('Feedback posted.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const interviewForm = document.getElementById('interview-form');
    if (interviewForm) {
      interviewForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const studentId = interviewForm.getAttribute('data-student-id');
        const status = document.getElementById('interview-status').value;
        const date = document.getElementById('interview-date').value;
        const result = document.getElementById('interview-result').value;
        const criteria = {};

        for (const c of state.coursePayload.course.interviewCriteria) {
          const ratingEl = document.getElementById(`crit-rating-${c.key}`);
          const noteEl = document.getElementById(`crit-note-${c.key}`);
          criteria[c.key] = {
            rating: ratingEl ? ratingEl.value : 'Developing',
            note: noteEl ? noteEl.value : ''
          };
        }

        try {
          state.facultyStudentDetail = await api.saveInterview(studentId, {
            status,
            date,
            result,
            criteria
          });
          api.showToast('Interview evaluation saved.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }
  }

  async function loadAllLevelProblemsForStudent(studentId) {
    const levelPayloads = await Promise.all(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => api.getStudentLevel(studentId, lvl))
    );
    const map = {};
    for (const lp of levelPayloads) {
      map[lp.level.level] = lp.problems;
    }
    state.facultyLevelProblems = map;
  }

  async function renderRoute(shouldFetch = true) {
    const main = document.getElementById('main-content');
    if (!main) return;
    renderHeaderNav();

    const hash = window.location.hash || '#/';

    if (shouldFetch && !state.coursePayload) {
      state.coursePayload = await api.getCourse();
    }

    try {
      if (hash === '#/' || hash === '') {
        main.innerHTML = pubView.renderHome(state.coursePayload, state.user);
        bindHomeOrLoginEvents();
        return;
      }

      if (hash === '#/login' || hash === '#/register') {
        if (state.user) {
          navigate(state.user.role === 'faculty' ? '#/faculty' : '#/student');
          return;
        }
        const mode = hash === '#/register' ? 'register' : 'login';
        main.innerHTML = pubView.renderAuthPage(mode, state.loginError);
        state.loginError = '';
        bindHomeOrLoginEvents();
        return;
      }

      if (!state.user) {
        navigate('#/login');
        return;
      }

      if (hash === '#/student') {
        if (state.user.role !== 'student') {
          navigate('#/faculty');
          return;
        }
        if (shouldFetch || !state.studentData) {
          state.studentData = await api.getStudent(state.user.id);
        }
        main.innerHTML = stuView.renderStudentDashboard(state.studentData, state.coursePayload);
        bindStudentEvents();
        return;
      }

      const stuLevelMatch = hash.match(/^#\/student\/level\/(\d+)$/);
      if (stuLevelMatch) {
        if (state.user.role !== 'student') {
          navigate('#/faculty');
          return;
        }
        const lvlNum = Number(stuLevelMatch[1]);
        if (
          shouldFetch ||
          !state.studentData ||
          !state.studentLevelPayload ||
          state.studentLevelPayload.level.level !== lvlNum
        ) {
          const [stuRes, lvlRes] = await Promise.all([
            api.getStudent(state.user.id),
            api.getStudentLevel(state.user.id, lvlNum)
          ]);
          state.studentData = stuRes;
          state.studentLevelPayload = lvlRes;
        }
        main.innerHTML = stuView.renderStudentLevel(state.studentLevelPayload, state.studentData);
        bindStudentEvents();
        return;
      }

      if (hash === '#/faculty') {
        if (state.user.role !== 'faculty') {
          navigate('#/student');
          return;
        }
        if (shouldFetch || !state.facultyPayload) {
          const isPrimary = Boolean(
            state.user.isPrimaryTeacher ||
              (state.user.email && state.user.email.toLowerCase() === 'bandaleaditya04567@gmail.com')
          );
          if (isPrimary) {
            const [facRes, teachersRes] = await Promise.all([
              api.getFacultyStudents(),
              api.getTeachers()
            ]);
            state.facultyPayload = facRes;
            state.teachersList = teachersRes.teachers || [];
          } else {
            state.facultyPayload = await api.getFacultyStudents();
          }
        }
        main.innerHTML = facView.renderFacultyDashboard(
          state.facultyPayload,
          state.coursePayload,
          state.facultyFilter,
          state.user,
          state.teachersList
        );
        bindFacultyDashboardEvents();
        return;
      }

      const facStuMatch = hash.match(/^#\/faculty\/student\/([a-zA-Z0-9_-]+)$/);
      if (facStuMatch) {
        if (state.user.role !== 'faculty') {
          navigate('#/student');
          return;
        }
        const stuId = facStuMatch[1];
        if (
          shouldFetch ||
          !state.facultyStudentDetail ||
          state.facultyStudentDetail.student.id !== stuId
        ) {
          state.facultyStudentDetail = await api.getStudent(stuId);
          await loadAllLevelProblemsForStudent(stuId);
        }
        main.innerHTML = facView.renderFacultyStudentDetail(
          state.facultyStudentDetail,
          state.coursePayload,
          state.facultyLevelProblems
        );
        bindFacultyDetailEvents();
        return;
      }

      main.innerHTML = `
        <div class="card stack-md">
          <h2>Page Not Found</h2>
          <p class="muted">The requested view could not be found.</p>
          <a href="#/" class="btn btn-navy" style="align-self:flex-start;">Return Home</a>
        </div>
      `;
    } catch (err) {
      if (err.status === 401) {
        state.user = null;
        renderHeaderNav();
        state.loginError = 'Your session expired. Please sign in again.';
        navigate('#/login');
        return;
      }
      main.innerHTML = `
        <div class="callout callout-error">
          <strong>Unable to load view:</strong> ${api.escapeHtml(err.message)}
        </div>
      `;
    }
  }

  async function init() {
    try {
      const [meRes, courseRes] = await Promise.all([api.getMe(), api.getCourse()]);
      state.user = meRes.authenticated ? meRes.user : null;
      state.coursePayload = courseRes;
    } catch (err) {
      api.showToast(err.message || 'Initialization error', true);
    }
    window.addEventListener('hashchange', () => renderRoute(true));
    renderRoute(false);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
