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
    studentLevelCache: {},
    facultyPayload: null,
    facultyStudentDetail: null,
    facultyLevelProblems: {},
    teachersList: [],
    curriculumPayload: null,
    curriculumLevel: 1,
    editingProblemId: null,
    pendingLevelRedirect: null,
    pendingVerifyEmail: '',
    loginError: '',
    selectedStudentIds: [],
    facultyFilter: {
      cohortId: 'all',
      search: '',
      statusFilter: '',
      selectionFilter: '',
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
        state.studentLevelCache = {};
        state.facultyPayload = null;
        state.facultyStudentDetail = null;
        state.facultyLevelProblems = {};
        state.teachersList = [];
        state.curriculumPayload = null;
        state.editingProblemId = null;
        state.pendingLevelRedirect = null;
        state.selectedStudentIds = [];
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
        const btn = loginForm.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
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
          if (err.requiresVerification && err.email) {
            state.pendingVerifyEmail = err.email;
            state.loginError = err.message;
            navigate('#/verify-email');
            return;
          }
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
        const cohortEl = document.getElementById('register-cohort');
        const cohortId = cohortEl ? cohortEl.value : undefined;
        const btn = registerForm.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Sending code…'; }
        try {
          const res = await api.register(name, email, password, cohortId);
          if (res.requiresVerification) {
            state.pendingVerifyEmail = res.email || email;
            state.loginError = '';
            api.showToast(res.message || 'Verification code sent to your email.');
            navigate('#/verify-email');
            return;
          }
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

    const verifyForm = document.getElementById('verify-otp-form');
    if (verifyForm) {
      verifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('otp-email').value;
        const code = document.getElementById('otp-code').value;
        const btn = verifyForm.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Verifying…'; }
        try {
          const res = await api.verifyOtp(email, code);
          state.user = res.user;
          state.pendingVerifyEmail = '';
          state.loginError = '';
          const targetLvl = state.pendingLevelRedirect;
          state.pendingLevelRedirect = null;
          api.showToast(`Email verified! Welcome, ${res.user.name}!`);
          navigate(targetLvl ? `#/student/level/${targetLvl}` : '#/student');
        } catch (err) {
          state.loginError = err.message;
          renderRoute();
        }
      });
    }

    const resendBtn = document.getElementById('resend-otp-btn');
    if (resendBtn) {
      resendBtn.addEventListener('click', async () => {
        const email = document.getElementById('otp-email')?.value || state.pendingVerifyEmail;
        try {
          const res = await api.resendOtp(email);
          api.showToast(res.message || 'Verification code resent.');
        } catch (err) {
          api.showToast(err.message, true);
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

        const submitBtn = form.querySelector('button[type="submit"]');
        const prevBtnText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Checking…';
        }
        try {
          const res = await api.submitProblem(state.user.id, problemId, answer);
          state.studentData = { cohort: res.cohort, student: res.student, progress: res.progress };

          if (res.correct) {
            if (state.studentLevelPayload && state.studentLevelPayload.level.level === res.problem.level) {
              const updatedLvlProg = (res.progress.levels || []).find(
                (l) => l.level === res.problem.level
              );
              if (updatedLvlProg) {
                state.studentLevelPayload.levelProgress = updatedLvlProg;
              }
              state.studentLevelPayload.problems = (state.studentLevelPayload.problems || []).map((p) =>
                p.id === problemId ? { ...p, ...res.problem } : p
              );
            }
            let msg = `Correct! +${res.xpDelta} XP`;
            if (res.levelCompletedNow) msg += ` · Level ${res.problem.level} Complete!`;
            if (res.nextLevelUnlockedNow) msg += ` · Level ${res.problem.level + 1} Unlocked!`;
            api.showToast(msg);
            renderRoute(false);
          } else {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = prevBtnText || 'Check Answer';
            }
            const fb = document.getElementById(`feedback_${problemId}`);
            if (fb) {
              fb.innerHTML = `<div class="callout callout-error"><strong>Try again (${res.problem.attempts} tries):</strong> ${api.escapeHtml(res.note)}</div>`;
            }
          }
        } catch (err) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = prevBtnText || 'Check Answer';
          }
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-hint-problem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const problemId = btn.getAttribute('data-hint-problem');
        btn.disabled = true;
        try {
          const res = await api.requestHint(state.user.id, problemId);
          state.studentData = { cohort: res.cohort, student: res.student, progress: res.progress };
          if (state.studentLevelPayload && state.studentLevelPayload.level.level === res.problem.level) {
            state.studentLevelPayload.problems = (state.studentLevelPayload.problems || []).map((p) =>
              p.id === problemId ? { ...p, ...res.problem } : p
            );
          }
          renderRoute(false);
        } catch (err) {
          btn.disabled = false;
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

    const selectionFilterSelect = document.getElementById('faculty-selection-filter');
    if (selectionFilterSelect) {
      selectionFilterSelect.addEventListener('change', () => {
        state.facultyFilter.selectionFilter = selectionFilterSelect.value;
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
        state.facultyFilter.selectionFilter = '';
        renderRoute(false);
      });
    }

    const activeCohortIdForMutation = () => {
      const sel = state.facultyFilter.cohortId;
      if (sel && sel !== 'all') return sel;
      const cohorts = (state.facultyPayload && state.facultyPayload.cohorts) || [];
      return (cohorts[0] && cohorts[0].id) || 'cohort_default';
    };

    const nextLectureBtn = document.getElementById('complete-next-lecture-btn');
    if (nextLectureBtn) {
      nextLectureBtn.addEventListener('click', async () => {
        const nextLvl = Number(nextLectureBtn.getAttribute('data-next-lecture'));
        try {
          state.facultyPayload = await api.updateLectureUnlock(nextLvl, {
            lectureCompleted: true,
            cohortId: activeCohortIdForMutation()
          });
          if (state.facultyFilter.cohortId === 'all') {
            state.facultyPayload = await api.getFacultyStudents('all');
          }
          state.coursePayload = await api.getCourse();
          api.showToast(`Level ${nextLvl} lecture marked delivered.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const cohortSelect = document.getElementById('faculty-cohort-select');
    if (cohortSelect) {
      cohortSelect.addEventListener('change', async () => {
        state.facultyFilter.cohortId = cohortSelect.value;
        state.selectedStudentIds = [];
        try {
          state.facultyPayload = await api.getFacultyStudents(state.facultyFilter.cohortId);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const createCohortForm = document.getElementById('create-cohort-form');
    if (createCohortForm) {
      createCohortForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('new-cohort-name').value;
        const code = document.getElementById('new-cohort-code').value;
        try {
          state.facultyPayload = await api.createCohort(name, code);
          state.facultyFilter.cohortId = state.facultyPayload.selectedCohortId || 'all';
          state.coursePayload = await api.getCourse();
          api.showToast(`Created cohort "${name.trim()}".`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const delCohortBtn = document.getElementById('delete-cohort-btn');
    if (delCohortBtn) {
      delCohortBtn.addEventListener('click', async () => {
        const cid = delCohortBtn.getAttribute('data-cohort-id');
        if (!window.confirm('Delete this empty cohort?')) return;
        try {
          state.facultyPayload = await api.deleteCohort(cid);
          state.facultyFilter.cohortId = 'all';
          state.coursePayload = await api.getCourse();
          api.showToast('Cohort deleted.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    document.querySelectorAll('[data-move-student-cohort]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const stuId = sel.getAttribute('data-move-student-cohort');
        const targetCohortId = sel.value;
        try {
          await api.moveStudentCohort(stuId, targetCohortId);
          state.facultyPayload = await api.getFacultyStudents(state.facultyFilter.cohortId);
          api.showToast('Student moved to selected cohort.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    document.querySelectorAll('[data-student-selection]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const stuId = sel.getAttribute('data-student-selection');
        const result = sel.value;
        try {
          state.facultyPayload = await api.updateStudentSelection(stuId, result, state.facultyFilter.cohortId);
          if (state.facultyStudentDetail && state.facultyStudentDetail.student.id === stuId) {
            state.facultyStudentDetail = null;
          }
          api.showToast('Student selection updated.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    const selectAllCb = document.getElementById('select-all-students');
    if (selectAllCb) {
      selectAllCb.addEventListener('change', () => {
        const visibleIds = Array.from(document.querySelectorAll('[data-select-student]')).map((cb) =>
          cb.getAttribute('data-select-student')
        );
        if (selectAllCb.checked) {
          state.selectedStudentIds = Array.from(new Set([...state.selectedStudentIds, ...visibleIds]));
        } else {
          const removeSet = new Set(visibleIds);
          state.selectedStudentIds = state.selectedStudentIds.filter((id) => !removeSet.has(id));
        }
        renderRoute(false);
      });
    }

    document.querySelectorAll('[data-select-student]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const stuId = cb.getAttribute('data-select-student');
        if (cb.checked) {
          if (!state.selectedStudentIds.includes(stuId)) {
            state.selectedStudentIds = [...state.selectedStudentIds, stuId];
          }
        } else {
          state.selectedStudentIds = state.selectedStudentIds.filter((id) => id !== stuId);
        }
        renderRoute(false);
      });
    });

    const bulkApplyBtn = document.getElementById('bulk-selection-apply');
    if (bulkApplyBtn) {
      bulkApplyBtn.addEventListener('click', async () => {
        const bulkSelect = document.getElementById('bulk-selection-result');
        const result = bulkSelect ? bulkSelect.value : '';
        if (state.selectedStudentIds.length === 0) return;
        try {
          state.facultyPayload = await api.bulkUpdateStudentSelection(
            state.selectedStudentIds,
            result,
            state.facultyFilter.cohortId
          );
          state.selectedStudentIds = [];
          state.facultyStudentDetail = null;
          api.showToast('Selected students updated.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    const bulkClearBtn = document.getElementById('bulk-selection-clear');
    if (bulkClearBtn) {
      bulkClearBtn.addEventListener('click', () => {
        state.selectedStudentIds = [];
        renderRoute(false);
      });
    }

    const unlockAllFacBtn = document.getElementById('unlock-all-lectures-btn');
    if (unlockAllFacBtn) {
      unlockAllFacBtn.addEventListener('click', async () => {
        try {
          state.facultyPayload = await api.unlockAllLectures(activeCohortIdForMutation());
          if (state.facultyFilter.cohortId === 'all') {
            state.facultyPayload = await api.getFacultyStudents('all');
          }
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
        const currentlyDelivered = btn.getAttribute('data-delivered') === 'true';
        const nextDelivered = !currentlyDelivered;
        try {
          state.facultyPayload = await api.updateLectureUnlock(lvl, {
            lectureCompleted: nextDelivered,
            cohortId: activeCohortIdForMutation()
          });
          if (state.facultyFilter.cohortId === 'all') {
            state.facultyPayload = await api.getFacultyStudents('all');
          }
          state.coursePayload = await api.getCourse();
          api.showToast(
            nextDelivered
              ? `Level ${lvl} marked delivered.`
              : `Level ${lvl} unmarked (pending delivery).`
          );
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
          state.facultyPayload = await api.updateLectureUnlock(lvl, {
            override: sel.value,
            cohortId: activeCohortIdForMutation()
          });
          if (state.facultyFilter.cohortId === 'all') {
            state.facultyPayload = await api.getFacultyStudents('all');
          }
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

    const removeDemoBtn = document.getElementById('remove-demo-students-btn');
    if (removeDemoBtn) {
      removeDemoBtn.addEventListener('click', async () => {
        if (!window.confirm('Remove all seeded demo students (@tensorschool.org)? Real registered students will be kept.')) {
          return;
        }
        try {
          state.facultyPayload = await api.removeDemoStudents(state.facultyFilter.cohortId);
          api.showToast('All demo students removed.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    document.querySelectorAll('[data-remove-student]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const stuId = btn.getAttribute('data-remove-student');
        const stuName = btn.getAttribute('data-student-name') || 'this student';
        if (!window.confirm(`Remove ${stuName} and all their progress records? This cannot be undone.`)) {
          return;
        }
        try {
          state.facultyPayload = await api.removeStudent(stuId);
          state.selectedStudentIds = state.selectedStudentIds.filter((id) => id !== stuId);
          api.showToast(`Removed ${stuName}.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });
  }

  function bindFacultyDetailEvents() {
    document.querySelectorAll('[data-detail-selection]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const studentId = btn.getAttribute('data-student-id');
        const result = btn.getAttribute('data-detail-selection') || '';
        try {
          await api.updateStudentSelection(studentId, result, state.facultyFilter.cohortId);
          if (state.facultyStudentDetail && state.facultyStudentDetail.student) {
            if (!state.facultyStudentDetail.student.interview) {
              state.facultyStudentDetail.student.interview = {
                status: 'Not scheduled',
                date: '',
                result: '',
                criteria: {}
              };
            }
            state.facultyStudentDetail.student.interview.result = result;
          }
          state.facultyPayload = null;
          const label =
            result === 'Pass recommended'
              ? 'Selected'
              : result === 'Not selected'
              ? 'Not Selected'
              : result === 'Further review'
              ? 'Further Review'
              : 'Pending';
          api.showToast(`Student marked as ${label}.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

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
          const res = await api.addComment(studentId, textEl.value);
          if (state.facultyStudentDetail && state.facultyStudentDetail.student) {
            state.facultyStudentDetail.student.facultyComments = res.facultyComments || [];
          }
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
        const status = document.getElementById('int-status').value;
        const date = document.getElementById('int-date').value;
        const result = document.getElementById('int-result').value;
        const criteria = {};

        for (const c of state.coursePayload.course.interviewCriteria) {
          const ratingEl = document.getElementById(`crit_rating_${c.key}`);
          const noteEl = document.getElementById(`crit_note_${c.key}`);
          criteria[c.key] = {
            rating: ratingEl ? ratingEl.value : 'Developing',
            note: noteEl ? noteEl.value : ''
          };
        }

        try {
          const res = await api.saveInterview(studentId, {
            status,
            date,
            result,
            criteria
          });
          if (state.facultyStudentDetail && state.facultyStudentDetail.student) {
            state.facultyStudentDetail.student.interview = res.interview;
          }
          state.facultyPayload = null;
          api.showToast('Interview evaluation saved.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }
  }

  function bindFacultyCurriculumEvents() {
    document.querySelectorAll('[data-curr-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.curriculumLevel = Number(btn.getAttribute('data-curr-level'));
        state.editingProblemId = null;
        renderRoute(false);
      });
    });

    const lvlForm = document.getElementById('edit-level-form');
    if (lvlForm) {
      lvlForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const lvl = Number(lvlForm.getAttribute('data-level'));
        const title = document.getElementById('level-title-input').value;
        const summary = document.getElementById('level-summary-input').value;
        try {
          state.curriculumPayload = await api.updateLevelDetails(lvl, { title, summary });
          state.coursePayload = await api.getCourse();
          api.showToast(`Level ${lvl} syllabus saved.`);
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    }

    document.querySelectorAll('[data-edit-curr-problem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingProblemId = btn.getAttribute('data-edit-curr-problem');
        renderRoute(false);
        document.getElementById('problem-editor-heading')?.scrollIntoView({ behavior: 'smooth' });
      });
    });

    const cancelEditBtn = document.getElementById('cancel-edit-problem-btn');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        state.editingProblemId = null;
        renderRoute(false);
      });
    }

    document.querySelectorAll('[data-delete-curr-problem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.getAttribute('data-delete-curr-problem');
        try {
          state.curriculumPayload = await api.deleteProblem(pid);
          if (state.editingProblemId === pid) state.editingProblemId = null;
          state.facultyPayload = null;
          api.showToast('Question deleted.');
          renderRoute(false);
        } catch (err) {
          api.showToast(err.message, true);
        }
      });
    });

    const typeSel = document.getElementById('curr-prob-type');
    if (typeSel) {
      typeSel.addEventListener('change', () => {
        const t = typeSel.value;
        document.getElementById('curr-type-mc').style.display = t === 'mc' ? 'flex' : 'none';
        document.getElementById('curr-type-accepted').style.display = t === 'fill' || t === 'fix' ? 'flex' : 'none';
        document.getElementById('curr-type-predict').style.display = t === 'predict' ? 'flex' : 'none';
        document.getElementById('curr-type-write').style.display = t === 'write' ? 'flex' : 'none';
      });
    }

    const probForm = document.getElementById('curriculum-problem-form');
    if (probForm) {
      probForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const level = Number(probForm.getAttribute('data-level'));
        const editingId = probForm.getAttribute('data-editing-id');
        const difficulty = document.getElementById('curr-prob-difficulty').value;
        const type = document.getElementById('curr-prob-type').value;
        const prompt = document.getElementById('curr-prob-prompt').value;
        const code = document.getElementById('curr-prob-code').value;
        const hint = document.getElementById('curr-prob-hint').value;
        const explanation = document.getElementById('curr-prob-explanation').value;

        const payload = { level, difficulty, type, prompt, code, hint, explanation };
        if (type === 'mc') {
          payload.choices = document.getElementById('curr-prob-choices').value.split('\n').map((s) => s.trim()).filter(Boolean);
          payload.answer = Number(document.getElementById('curr-prob-mc-answer').value);
        } else if (type === 'fill' || type === 'fix') {
          payload.accepted = document.getElementById('curr-prob-accepted').value.split('\n').map((s) => s.trim()).filter(Boolean);
        } else if (type === 'predict') {
          payload.output = document.getElementById('curr-prob-output').value;
        } else if (type === 'write') {
          payload.must = document.getElementById('curr-prob-must').value.split('\n').map((s) => s.trim()).filter(Boolean);
        }

        try {
          if (editingId) {
            state.curriculumPayload = await api.updateProblem(editingId, payload);
            state.editingProblemId = null;
            api.showToast('Question updated.');
          } else {
            state.curriculumPayload = await api.createProblem(payload);
            api.showToast(`Question added to Level ${level}.`);
          }
          state.facultyPayload = null;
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

      if (hash === '#/login' || hash === '#/register' || hash === '#/verify-email') {
        if (state.user) {
          navigate(state.user.role === 'faculty' ? '#/faculty' : '#/student');
          return;
        }
        const mode = hash === '#/register' ? 'register' : hash === '#/verify-email' ? 'verify' : 'login';
        const cohorts = (state.coursePayload && state.coursePayload.cohorts) || [];
        main.innerHTML = pubView.renderAuthPage(mode, state.loginError, state.pendingVerifyEmail, cohorts);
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
        if (!state.studentData || !state.studentData.student || state.studentData.student.id !== state.user.id) {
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
        const needStudent =
          !state.studentData || !state.studentData.student || state.studentData.student.id !== state.user.id;
        const cachedLvl = state.studentLevelCache[lvlNum];
        const needLevel = !cachedLvl || (cachedLvl.unlocked === false && shouldFetch);

        if (needStudent && needLevel) {
          const [stuRes, lvlRes] = await Promise.all([
            api.getStudent(state.user.id),
            api.getStudentLevel(state.user.id, lvlNum)
          ]);
          state.studentData = stuRes;
          state.studentLevelCache[lvlNum] = lvlRes;
          state.studentLevelPayload = lvlRes;
        } else {
          if (needStudent) {
            state.studentData = await api.getStudent(state.user.id);
          }
          if (needLevel) {
            state.studentLevelCache[lvlNum] = await api.getStudentLevel(state.user.id, lvlNum);
          }
          state.studentLevelPayload = state.studentLevelCache[lvlNum];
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
              api.getFacultyStudents(state.facultyFilter.cohortId),
              api.getTeachers()
            ]);
            state.facultyPayload = facRes;
            state.teachersList = teachersRes.teachers || [];
          } else {
            state.facultyPayload = await api.getFacultyStudents(state.facultyFilter.cohortId);
          }
        }
        main.innerHTML = facView.renderFacultyDashboard(
          state.facultyPayload,
          state.coursePayload,
          state.facultyFilter,
          state.user,
          state.teachersList,
          state.selectedStudentIds
        );
        bindFacultyDashboardEvents();
        return;
      }

      if (hash === '#/faculty/curriculum') {
        if (state.user.role !== 'faculty') {
          navigate('#/student');
          return;
        }
        if (shouldFetch || !state.curriculumPayload) {
          state.curriculumPayload = await api.getCurriculum();
        }
        main.innerHTML = facView.renderFacultyCurriculum(
          state.curriculumPayload,
          state.curriculumLevel,
          state.editingProblemId
        );
        bindFacultyCurriculumEvents();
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

  function initChallengeProtection() {
    let lastNoticeAt = 0;
    let shieldTimer = null;

    function notifyProtected(msg = 'Copying, screenshots, or inspecting challenge questions is disabled.') {
      const now = Date.now();
      if (now - lastNoticeAt > 1800) {
        lastNoticeAt = now;
        api.showToast(msg, true);
      }
    }

    function isProtectedLevelView() {
      return Boolean(state.user && state.user.role === 'student' && /^#\/student\/level\/\d+$/.test(window.location.hash));
    }

    function setArenaShielded(shielded, durationMs = 0) {
      if (shieldTimer) {
        clearTimeout(shieldTimer);
        shieldTimer = null;
      }
      const arena = document.querySelector('.protected-arena');
      if (!arena) return;
      if (shielded && isProtectedLevelView()) {
        arena.classList.add('is-screen-shielded');
        if (durationMs > 0) {
          shieldTimer = setTimeout(() => {
            if (!document.hidden && document.hasFocus()) {
              arena.classList.remove('is-screen-shielded');
            }
          }, durationMs);
        }
      } else {
        arena.classList.remove('is-screen-shielded');
      }
    }

    function isEditableTarget(el) {
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA';
    }

    ['copy', 'cut', 'contextmenu', 'dragstart'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => {
        if (!isProtectedLevelView()) return;
        const inArena = e.target && e.target.closest && e.target.closest('.protected-arena');
        if (!inArena) return;
        if (evtName === 'cut' && isEditableTarget(e.target)) return;
        e.preventDefault();
        notifyProtected();
      });
    });

    document.addEventListener('selectstart', (e) => {
      if (!isProtectedLevelView()) return;
      if (isEditableTarget(e.target)) return;
      const inArena = e.target && e.target.closest && e.target.closest('.protected-arena');
      if (inArena) {
        e.preventDefault();
      }
    });

    window.addEventListener('blur', () => {
      if (isProtectedLevelView()) {
        setArenaShielded(true);
      }
    });

    window.addEventListener('focus', () => {
      if (!document.hidden) {
        setArenaShielded(false);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!isProtectedLevelView()) return;
      setArenaShielded(Boolean(document.hidden));
    });

    document.addEventListener('keyup', (e) => {
      if (!isProtectedLevelView()) return;
      const key = String(e.key || '').toLowerCase();
      if (key === 'printscreen') {
        setArenaShielded(true, 3000);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText('').catch(() => {});
        }
        notifyProtected('Screenshots are not permitted during challenges.');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!isProtectedLevelView()) return;
      const key = String(e.key || '').toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const editable = isEditableTarget(e.target);

      const isMacShot = e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key);
      const isWinSnip = (e.metaKey || e.ctrlKey) && e.shiftKey && key === 's';
      if (key === 'printscreen' || isMacShot || isWinSnip) {
        e.preventDefault();
        setArenaShielded(true, 3000);
        notifyProtected('Screenshots are not permitted during challenges.');
        return;
      }

      if (key === 'f12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(key))) {
        e.preventDefault();
        notifyProtected();
        return;
      }
      if (mod && ['p', 's', 'u'].includes(key)) {
        e.preventDefault();
        notifyProtected();
        return;
      }
      if (mod && ['c', 'x', 'a'].includes(key) && !editable) {
        e.preventDefault();
        notifyProtected();
      }
    });
  }

  async function init() {
    initChallengeProtection();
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
