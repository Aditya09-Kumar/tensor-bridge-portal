(function () {
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, isError = false) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const item = document.createElement('div');
    item.className = isError ? 'toast is-error' : 'toast';
    item.textContent = message;
    region.appendChild(item);
    setTimeout(() => {
      item.remove();
    }, 3200);
  }

  function statusBadgeHtml(status) {
    if (status === 'On track') {
      return '<span class="status-badge status-ontrack">&#10003; On track</span>';
    }
    if (status === 'Needs support') {
      return '<span class="status-badge status-support">&#9888; Needs support</span>';
    }
    if (status === 'Behind') {
      return '<span class="status-badge status-behind">&#9679; Behind</span>';
    }
    return `<span class="status-badge status-neutral">${escapeHtml(status)}</span>`;
  }

  function difficultyBadgeHtml(diff) {
    if (diff === 'Easy') return '<span class="diff-badge diff-easy">Easy</span>';
    if (diff === 'Medium') return '<span class="diff-badge diff-medium">Medium</span>';
    return '<span class="diff-badge diff-difficult">Hard</span>';
  }

  async function request(url, options = {}) {
    const config = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };
    const res = await fetch(url, config);
    const contentType = res.headers.get('content-type') || '';
    const body = contentType.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const err = new Error((body && body.error) || `Request failed (${res.status})`);
      err.status = res.status;
      if (body && body.requiresVerification) err.requiresVerification = true;
      if (body && body.email) err.email = body.email;
      throw err;
    }
    return body;
  }

  window.PortalApi = {
    escapeHtml,
    showToast,
    statusBadgeHtml,
    difficultyBadgeHtml,
    getCourse: () => request('/api/course'),
    getMe: () => request('/api/auth/me'),
    login: (email, password) =>
      request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      }),
    register: (name, email, password, cohortId) =>
      request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, cohortId })
      }),
    verifyOtp: (email, code) =>
      request('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, code })
      }),
    resendOtp: (email) =>
      request('/api/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email })
      }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    changePassword: (currentPassword, newPassword) =>
      request('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword })
      }),
    getStudent: (id) => request(`/api/students/${encodeURIComponent(id)}`),
    getStudentLevel: (id, level) =>
      request(`/api/students/${encodeURIComponent(id)}/levels/${Number(level)}`),
    submitProblem: (id, problemId, answer) =>
      request(`/api/students/${encodeURIComponent(id)}/problems/${encodeURIComponent(problemId)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answer })
      }),
    requestHint: (id, problemId) =>
      request(`/api/students/${encodeURIComponent(id)}/problems/${encodeURIComponent(problemId)}/hint`, {
        method: 'POST'
      }),
    facultyToggleProblem: (id, problemId, completed) =>
      request(`/api/students/${encodeURIComponent(id)}/problems/${encodeURIComponent(problemId)}/toggle`, {
        method: 'PUT',
        body: JSON.stringify({ completed })
      }),
    toggleOutcome: (id, outcomeId, completed) =>
      request(`/api/students/${encodeURIComponent(id)}/outcomes`, {
        method: 'PUT',
        body: JSON.stringify({ outcomeId, completed })
      }),
    saveExplanation: (id, level, explanation) =>
      request(`/api/students/${encodeURIComponent(id)}/levels/${Number(level)}/explanation`, {
        method: 'PUT',
        body: JSON.stringify({ explanation })
      }),
    unlockStudentLevels: (id, payload) =>
      request(`/api/students/${encodeURIComponent(id)}/unlock`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    getFacultyStudents: (cohortId = '') =>
      request(
        cohortId && cohortId !== 'all'
          ? `/api/faculty/students?cohortId=${encodeURIComponent(cohortId)}`
          : '/api/faculty/students'
      ),
    createCohort: (name, code) =>
      request('/api/faculty/cohorts', {
        method: 'POST',
        body: JSON.stringify({ name, code })
      }),
    deleteCohort: (cohortId) =>
      request(`/api/faculty/cohorts/${encodeURIComponent(cohortId)}`, {
        method: 'DELETE'
      }),
    moveStudentCohort: (studentId, cohortId) =>
      request(`/api/faculty/students/${encodeURIComponent(studentId)}/cohort`, {
        method: 'PUT',
        body: JSON.stringify({ cohortId })
      }),
    removeStudent: (studentId) =>
      request(`/api/faculty/students/${encodeURIComponent(studentId)}`, {
        method: 'DELETE'
      }),
    removeDemoStudents: (cohortId = 'all') =>
      request('/api/faculty/students/remove-demo', {
        method: 'POST',
        body: JSON.stringify({ cohortId })
      }),
    unlockAllLectures: (cohortId = '') =>
      request('/api/faculty/lectures/unlock-all', {
        method: 'PUT',
        body: JSON.stringify(cohortId ? { cohortId } : {})
      }),
    updateLectureUnlock: (level, payload) =>
      request('/api/faculty/lectures', {
        method: 'PUT',
        body: JSON.stringify({ level, ...payload })
      }),
    addComment: (id, text) =>
      request(`/api/faculty/students/${encodeURIComponent(id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text })
      }),
    saveInterview: (id, payload) =>
      request(`/api/faculty/students/${encodeURIComponent(id)}/interview`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    updateStudentSelection: (id, result, cohortId = '') =>
      request(`/api/faculty/students/${encodeURIComponent(id)}/selection`, {
        method: 'PUT',
        body: JSON.stringify({ result, cohortId })
      }),
    bulkUpdateStudentSelection: (studentIds, result, cohortId = '') =>
      request('/api/faculty/students/selection', {
        method: 'PUT',
        body: JSON.stringify({ studentIds, result, cohortId })
      }),
    updateCohortDay: (currentDay) =>
      request('/api/faculty/cohort', {
        method: 'PUT',
        body: JSON.stringify({ currentDay })
      }),
    getTeachers: () => request('/api/faculty/teachers'),
    registerTeacher: (name, email, password) =>
      request('/api/faculty/teachers', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      }),
    removeTeacher: (teacherId) =>
      request(`/api/faculty/teachers/${encodeURIComponent(teacherId)}`, {
        method: 'DELETE'
      }),
    getCurriculum: () => request('/api/faculty/curriculum'),
    updateLevelDetails: (level, payload) =>
      request(`/api/faculty/levels/${Number(level)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    createProblem: (payload) =>
      request('/api/faculty/problems', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    updateProblem: (problemId, payload) =>
      request(`/api/faculty/problems/${encodeURIComponent(problemId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    deleteProblem: (problemId) =>
      request(`/api/faculty/problems/${encodeURIComponent(problemId)}`, {
        method: 'DELETE'
      })
  };
})();
