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
    return '<span class="diff-badge diff-difficult">Difficult</span>';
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
    register: (name, email, password) =>
      request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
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
    getFacultyStudents: () => request('/api/faculty/students'),
    unlockAllLectures: () =>
      request('/api/faculty/lectures/unlock-all', {
        method: 'PUT'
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
      })
  };
})();
