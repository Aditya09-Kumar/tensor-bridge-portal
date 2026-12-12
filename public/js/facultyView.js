(function () {
  const { escapeHtml, statusBadgeHtml, difficultyBadgeHtml } = window.PortalApi;
  const { renderProblemsPerLevelChart } = window.PortalCharts;

  function sortStudents(rows, sortKey, sortDir) {
    const dir = sortDir === 'asc' ? 1 : -1;
    const statusOrder = { 'Behind': 1, 'Needs support': 2, 'On track': 3 };
    return [...rows].sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortKey === 'progressPct') return (a.progressPct - b.progressPct) * dir;
      if (sortKey === 'xp') return (a.xp - b.xp) * dir;
      if (sortKey === 'completedLevelsCount') return (a.completedLevelsCount - b.completedLevelsCount) * dir;
      if (sortKey === 'tasksDoneThisWeek') return (a.tasksDoneThisWeek - b.tasksDoneThisWeek) * dir;
      if (sortKey === 'lastActivity') return a.lastActivity.localeCompare(b.lastActivity) * dir;
      if (sortKey === 'status') return ((statusOrder[a.status] || 0) - (statusOrder[b.status] || 0)) * dir;
      return 0;
    });
  }

  function renderFacultyDashboard(facultyPayload, coursePayload, filterState, currentUser, teachersList) {
    const { cohort, summary, students } = facultyPayload;
    const { course } = coursePayload;
    const { search, statusFilter, sortKey, sortDir } = filterState;
    const isPrimary = Boolean(
      currentUser &&
        (currentUser.isPrimaryTeacher ||
          (currentUser.email && currentUser.email.toLowerCase() === 'bandaleaditya04567@gmail.com'))
    );
    const teachers = Array.isArray(teachersList) ? teachersList : [];

    const completedSet = new Set(cohort.completedLectures || []);
    const overrides = cohort.levelOverrides || {};
    const nextPendingLecture = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((d) => !completedSet.has(d));

    const query = (search || '').trim().toLowerCase();
    let visible = students.filter((s) => {
      const matchesSearch =
        !query || s.name.toLowerCase().includes(query) || s.email.toLowerCase().includes(query);
      const matchesStatus = !statusFilter || s.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
    visible = sortStudents(visible, sortKey || 'name', sortDir || 'asc');

    return `
      <div class="stack-lg">
        <div class="flex-between">
          <div>
            <h1 style="margin:0 0 4px; font-size:1.55rem; color:var(--color-heading);">Faculty Dashboard</h1>
            <p class="muted" style="margin:0;">${escapeHtml(cohort.name)} · Manage lectures, level unlocks &amp; interviews</p>
          </div>
          <div class="flex-wrap">
            <a href="/api/faculty/students/export.csv" class="btn btn-secondary" download>Export Class CSV</a>
          </div>
        </div>

        <section class="grid-3" aria-label="Cohort summary metrics">
          <div class="kpi-card">
            <p class="kpi-label">Total Students</p>
            <p class="kpi-value">${summary.totalStudents}</p>
            <p class="kpi-sub">Active bridge course cohort</p>
          </div>
          <div class="kpi-card is-green">
            <p class="kpi-label">Average Progress</p>
            <p class="kpi-value">${summary.avgProgress}%</p>
            <p class="kpi-sub">Benchmark lecture: Level ${cohort.currentDay} of 10</p>
          </div>
          <div class="kpi-card is-warn">
            <p class="kpi-label">Needing Support</p>
            <p class="kpi-value">${summary.needingSupport}</p>
            <p class="kpi-sub">Students 1+ levels behind schedule</p>
          </div>
        </section>

        <section class="card stack-md" aria-labelledby="lecture-unlock-heading">
          <div class="flex-between">
            <div>
              <h2 id="lecture-unlock-heading" class="section-title">Lectures &amp; Level Unlocks</h2>
              <p class="muted" style="margin:0;">In <strong>Auto</strong> mode, Level N opens once Level N-1 is complete and Lecture N is marked delivered.</p>
            </div>
            <div class="flex-wrap">
              ${
                nextPendingLecture
                  ? `<button type="button" id="complete-next-lecture-btn" data-next-lecture="${nextPendingLecture}" class="btn btn-navy btn-sm">
                       Mark Lecture ${nextPendingLecture} Delivered &amp; Unlock
                     </button>`
                  : '<span class="status-badge status-ontrack">&#10003; All 10 Lectures Completed</span>'
              }
              <button type="button" id="unlock-all-lectures-btn" class="btn btn-primary btn-sm">Unlock All 10 Levels</button>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Topic</th>
                  <th>Lecture Status</th>
                  <th>Unlock Mode Override</th>
                </tr>
              </thead>
              <tbody>
                ${course.levels
                  .map((l) => {
                    const delivered = completedSet.has(l.level);
                    const mode = overrides[String(l.level)] || 'auto';
                    return `
                      <tr>
                        <td><strong>Level ${l.level}</strong></td>
                        <td>${escapeHtml(l.title)}</td>
                        <td>
                          <button type="button"
                            class="btn btn-sm ${delivered ? 'btn-primary' : 'btn-secondary'}"
                            data-toggle-lecture="${l.level}"
                            data-delivered="${delivered ? 'true' : 'false'}">
                            ${delivered ? '&#10003; Delivered' : 'Mark Delivered'}
                          </button>
                        </td>
                        <td>
                          <label for="ovr_${l.level}" class="skip-link">Override for Level ${l.level}</label>
                          <select id="ovr_${l.level}" data-level-override="${l.level}" style="width:auto; min-width:175px;">
                            <option value="auto" ${mode === 'auto' ? 'selected' : ''}>Auto (After Lecture)</option>
                            <option value="open" ${mode === 'open' ? 'selected' : ''}>Open Now (Override)</option>
                            <option value="locked" ${mode === 'locked' ? 'selected' : ''}>Locked (Override)</option>
                          </select>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card stack-md" aria-labelledby="class-table-heading">
          <div class="flex-between">
            <h2 id="class-table-heading" class="section-title">Class Roster (${visible.length} shown)</h2>
          </div>

          <div class="faculty-toolbar">
            <div class="form-group">
              <label for="faculty-search">Search Student (Name or Email)</label>
              <input id="faculty-search" type="text" value="${escapeHtml(search || '')}" placeholder="Search Aarav or student01...">
            </div>
            <div class="form-group">
              <label for="faculty-status-filter">Filter by Status</label>
              <select id="faculty-status-filter">
                <option value="" ${!statusFilter ? 'selected' : ''}>All Statuses</option>
                <option value="On track" ${statusFilter === 'On track' ? 'selected' : ''}>On track</option>
                <option value="Needs support" ${statusFilter === 'Needs support' ? 'selected' : ''}>Needs support</option>
                <option value="Behind" ${statusFilter === 'Behind' ? 'selected' : ''}>Behind</option>
              </select>
            </div>
            <div class="form-group">
              <label for="faculty-sort-key">Sort By</label>
              <select id="faculty-sort-key">
                <option value="name" ${sortKey === 'name' ? 'selected' : ''}>Name</option>
                <option value="progressPct" ${sortKey === 'progressPct' ? 'selected' : ''}>Progress %</option>
                <option value="xp" ${sortKey === 'xp' ? 'selected' : ''}>XP</option>
                <option value="completedLevelsCount" ${sortKey === 'completedLevelsCount' ? 'selected' : ''}>Levels Complete</option>
                <option value="tasksDoneThisWeek" ${sortKey === 'tasksDoneThisWeek' ? 'selected' : ''}>This Week Problems</option>
                <option value="lastActivity" ${sortKey === 'lastActivity' ? 'selected' : ''}>Last Activity</option>
                <option value="status" ${sortKey === 'status' ? 'selected' : ''}>Status</option>
              </select>
            </div>
            <div class="form-group">
              <label for="faculty-sort-dir">Order</label>
              <select id="faculty-sort-dir">
                <option value="asc" ${sortDir === 'asc' ? 'selected' : ''}>Ascending</option>
                <option value="desc" ${sortDir === 'desc' ? 'selected' : ''}>Descending</option>
              </select>
            </div>
          </div>

          ${
            students.length === 0
              ? `<div class="callout">
                   <p style="margin:0;"><strong>No students registered yet.</strong> Students can create their own account from the <strong>Create Student Account</strong> page.</p>
                 </div>`
              : visible.length === 0
              ? `<div class="callout">
                   <p style="margin:0 0 8px;"><strong>No students match your current search or status filter.</strong></p>
                   <button type="button" id="clear-faculty-filters" class="btn btn-secondary btn-sm">Clear Filters</button>
                 </div>`
              : `<div class="table-wrap">
                   <table>
                     <thead>
                       <tr>
                         <th>Name</th>
                         <th>Email</th>
                         <th>Progress %</th>
                         <th>Levels / XP</th>
                         <th>This Week</th>
                         <th>Last Activity</th>
                         <th>Status</th>
                         <th>Action</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${visible
                         .map(
                           (s) => `
                         <tr>
                           <td><strong>${escapeHtml(s.name)}</strong></td>
                           <td>${escapeHtml(s.email)}</td>
                           <td style="min-width:115px;">
                             <strong>${s.progressPct}%</strong>
                             <div class="progress-track" style="height:7px; margin-top:4px;">
                               <div class="progress-fill" style="width:${s.progressPct}%;"></div>
                             </div>
                           </td>
                           <td>L${s.completedLevelsCount}/10 · ${s.xp} XP</td>
                           <td>${s.tasksDoneThisWeek}</td>
                           <td style="white-space:nowrap;">${escapeHtml(s.lastActivity)}</td>
                           <td>${statusBadgeHtml(s.status)}</td>
                           <td>
                             <a href="#/faculty/student/${encodeURIComponent(s.id)}" class="btn btn-navy btn-sm">Open Detail</a>
                           </td>
                         </tr>
                       `
                         )
                         .join('')}
                     </tbody>
                   </table>
                 </div>`
          }
        </section>

        <section class="card stack-md" aria-labelledby="teacher-security-heading">
          <div>
            <h2 id="teacher-security-heading" class="section-title">Teacher Account Security</h2>
            <p class="muted" style="margin:0;">Update the password for your faculty account (<code>${escapeHtml((currentUser && currentUser.email) || 'bandaleaditya04567@gmail.com')}</code>).</p>
          </div>
          <form id="change-password-form" class="grid-3" style="align-items:end;">
            <div class="form-group">
              <label for="cur-password">Current Password</label>
              <input id="cur-password" type="password" autocomplete="current-password" required placeholder="Current password">
            </div>
            <div class="form-group">
              <label for="new-password">New Password (8+ chars)</label>
              <input id="new-password" type="password" autocomplete="new-password" required minlength="8" placeholder="New password">
            </div>
            <div>
              <button type="submit" class="btn btn-navy">Update Password</button>
            </div>
          </form>
        </section>

        ${
          isPrimary
            ? `<section class="card stack-md" aria-labelledby="manage-teachers-heading">
                 <div>
                   <h2 id="manage-teachers-heading" class="section-title">Register &amp; Manage Teachers</h2>
                   <p class="muted" style="margin:0;">Add other teachers so they can sign in and access the Faculty Dashboard.</p>
                 </div>
                 <form id="register-teacher-form" class="grid-4" style="align-items:end;">
                   <div class="form-group">
                     <label for="teacher-name">Teacher Name</label>
                     <input id="teacher-name" type="text" required minlength="2" placeholder="Prof. Name">
                   </div>
                   <div class="form-group">
                     <label for="teacher-email">Teacher Email</label>
                     <input id="teacher-email" type="email" required placeholder="teacher@university.edu">
                   </div>
                   <div class="form-group">
                     <label for="teacher-password">Password (8+ chars)</label>
                     <input id="teacher-password" type="password" required minlength="8" placeholder="Initial password">
                   </div>
                   <div>
                     <button type="submit" class="btn btn-primary">Register Teacher</button>
                   </div>
                 </form>
                 ${
                   teachers.length > 0
                     ? `<div class="table-wrap">
                          <table>
                            <thead>
                              <tr><th>Name</th><th>Email</th><th>Access</th><th>Action</th></tr>
                            </thead>
                            <tbody>
                              ${teachers
                                .map(
                                  (t) => `
                                <tr>
                                  <td><strong>${escapeHtml(t.name)}</strong></td>
                                  <td>${escapeHtml(t.email)}</td>
                                  <td>${t.isPrimary ? '<span class="status-badge status-ontrack">Primary Admin</span>' : '<span class="status-badge status-cyan">Teacher</span>'}</td>
                                  <td>
                                    ${
                                      t.isPrimary
                                        ? '<span class="muted">—</span>'
                                        : `<button type="button" class="btn btn-secondary btn-sm" data-remove-teacher="${escapeHtml(t.id)}">Remove</button>`
                                    }
                                  </td>
                                </tr>
                              `
                                )
                                .join('')}
                            </tbody>
                          </table>
                        </div>`
                     : ''
                 }
               </section>`
            : ''
        }
      </div>
    `;
  }

  function renderFacultyStudentDetail(detailPayload, coursePayload, levelDetailsMap) {
    const { student, progress } = detailPayload;
    const { course } = coursePayload;
    const doneOutcomes = new Set(student.completedOutcomeIds || []);
    const explanations = student.programExplanations || {};
    const comments = student.facultyComments || [];
    const interview = student.interview || { status: 'Not scheduled', date: '', result: '', criteria: {} };

    return `
      <div class="stack-lg">
        <div class="flex-between">
          <div>
            <a href="#/faculty" class="btn btn-secondary btn-sm">&larr; Back to Class Table</a>
            <h1 style="margin:10px 0 4px; font-size:1.55rem; color:var(--color-heading);">${escapeHtml(student.name)}</h1>
            <p class="muted" style="margin:0;">${escapeHtml(student.email)} · Last active: ${escapeHtml(student.lastActivity)}</p>
          </div>
          <div class="flex-wrap">
            ${statusBadgeHtml(progress.status)}
            <span class="status-badge status-cyan">${progress.progressPct}% Progress · ${progress.xp} XP · ${progress.stars}&#9733;</span>
          </div>
        </div>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="detail-chart-heading">
            <h2 id="detail-chart-heading" class="section-title">Problems Solved Per Level</h2>
            ${renderProblemsPerLevelChart(progress.problemsPerLevel)}
          </section>

          <section class="card stack-md" aria-labelledby="detail-practical-heading">
            <h2 id="detail-practical-heading" class="section-title">8 Core Practical Exercises</h2>
            <div class="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Exercise</th><th>Level</th><th>State</th></tr></thead>
                <tbody>
                  ${progress.practicalChecklist
                    .map(
                      (ex) => `
                    <tr>
                      <td>${ex.number}</td>
                      <td>${escapeHtml(ex.title)}</td>
                      <td>L${ex.level}</td>
                      <td>${ex.completed ? '<span class="status-badge status-ontrack">&#10003; Solved</span>' : '<span class="status-badge status-neutral">Pending</span>'}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section class="card stack-md" aria-labelledby="faculty-edit-levels-heading">
          <div>
            <h2 id="faculty-edit-levels-heading" class="section-title">Level-by-Level Challenge Completion (2 Easy · 2 Medium · 1 Difficult)</h2>
            <p class="muted" style="margin:0;">Inspect or manually mark any challenge complete/incomplete for this student.</p>
          </div>

          <div class="grid-2">
            ${progress.levels
              .map((lvlProg) => {
                const probs = levelDetailsMap[lvlProg.level] || [];
                return `
                  <div style="padding:14px; border:1px solid var(--color-border-light); border-radius:var(--radius-sm); background:var(--color-surface-alt);" class="stack-md">
                    <div class="flex-between">
                      <strong>Level ${lvlProg.level}: ${escapeHtml(lvlProg.title)}</strong>
                      <span class="muted" style="font-size:0.78rem;">${lvlProg.done}/5 solved · ${lvlProg.unlocked ? 'Unlocked' : 'Locked'}</span>
                    </div>
                    <div class="stack-md" style="gap:6px;">
                      ${probs
                        .map(
                          (p) => `
                        <label class="check-row" style="background:#FFFFFF;">
                          <input type="checkbox" data-faculty-problem="${escapeHtml(p.id)}" data-student-id="${escapeHtml(student.id)}" ${p.status === 'correct' ? 'checked' : ''}>
                          <div style="font-size:0.84rem;">
                            <div class="flex-wrap" style="gap:6px; margin-bottom:2px;">
                              <strong>Q${p.number}</strong>
                              ${difficultyBadgeHtml(p.difficulty)}
                              <span class="muted" style="font-size:0.76rem;">(${p.attempts} tries)</span>
                            </div>
                            <span>${escapeHtml(p.prompt)}</span>
                          </div>
                        </label>
                      `
                        )
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div style="margin-top:8px;">
            <h3 style="margin:0 0 8px; font-size:1rem; color:var(--color-heading);">Learning Outcomes</h3>
            <div class="grid-2" style="gap:8px;">
              ${course.learningOutcomes
                .map(
                  (lo) => `
                <label class="check-row">
                  <input type="checkbox" data-faculty-outcome="${escapeHtml(lo.id)}" data-student-id="${escapeHtml(student.id)}" ${doneOutcomes.has(lo.id) ? 'checked' : ''}>
                  <span style="font-size:0.86rem;">${escapeHtml(lo.text)}</span>
                </label>
              `
                )
                .join('')}
            </div>
          </div>
        </section>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="student-explanations-heading">
            <h2 id="student-explanations-heading" class="section-title">"Explain Your Program" Notes</h2>
            ${
              Object.keys(explanations).length === 0
                ? '<div class="callout"><p style="margin:0;">This student has not submitted any written program explanations yet.</p></div>'
                : `<div class="stack-md" style="gap:10px;">
                    ${Object.entries(explanations)
                      .sort((a, b) => Number(a[0]) - Number(b[0]))
                      .map(
                        ([lvl, txt]) => `
                      <div style="padding:12px; border:1px solid var(--color-border-light); border-radius:var(--radius-sm); background:var(--color-surface-alt);">
                        <strong style="display:block; margin-bottom:4px; color:var(--color-heading);">Level ${escapeHtml(lvl)} Explanation</strong>
                        <p style="margin:0; font-size:0.9rem;">${escapeHtml(txt)}</p>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
            }
          </section>

          <section class="card stack-md" aria-labelledby="faculty-comments-heading">
            <h2 id="faculty-comments-heading" class="section-title">Faculty Comments (Visible to Student)</h2>
            <form id="faculty-comment-form" data-student-id="${escapeHtml(student.id)}" class="stack-md">
              <div class="form-group">
                <label for="new-faculty-comment">Add Feedback Comment</label>
                <textarea id="new-faculty-comment" name="text" required maxlength="500" placeholder="Write constructive feedback visible on the student's dashboard..."></textarea>
              </div>
              <button type="submit" class="btn btn-navy" style="align-self:flex-start;">Post Comment</button>
            </form>

            ${
              comments.length === 0
                ? '<p class="muted" style="margin:0;">No comments recorded yet.</p>'
                : `<div class="stack-md" style="gap:8px;">
                    ${comments
                      .map(
                        (c) => `
                      <div style="padding:10px 12px; border:1px solid var(--color-border-light); border-left:4px solid var(--color-green); border-radius:var(--radius-sm);">
                        <div class="flex-between" style="font-size:0.82rem; margin-bottom:3px;">
                          <strong>${escapeHtml(c.author)}</strong>
                          <span class="muted">${escapeHtml(c.createdAt)}</span>
                        </div>
                        <p style="margin:0; font-size:0.9rem;">${escapeHtml(c.text)}</p>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
            }
          </section>
        </div>

        <section class="card stack-md" aria-labelledby="interview-sheet-heading">
          <div class="flex-between">
            <div>
              <h2 id="interview-sheet-heading" class="section-title">Personal Interview Scoring Sheet</h2>
              <p class="muted" style="margin:0;">Face-to-face personal interview record (no written or online test).</p>
            </div>
            <span class="status-badge status-warn">&#128274; Faculty-Only Ratings &amp; Result</span>
          </div>

          <form id="interview-form" data-student-id="${escapeHtml(student.id)}" class="stack-md">
            <div class="grid-3">
              <div class="form-group">
                <label for="int-status">Interview Status</label>
                <select id="int-status" name="status">
                  ${['Not scheduled', 'Scheduled', 'Completed']
                    .map((st) => `<option value="${st}" ${interview.status === st ? 'selected' : ''}>${st}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="int-date">Interview Date</label>
                <input id="int-date" name="date" type="date" value="${escapeHtml(interview.date || '')}">
              </div>
              <div class="form-group">
                <label for="int-result">Final Result (Faculty Only)</label>
                <select id="int-result" name="result">
                  <option value="" ${!interview.result ? 'selected' : ''}>Pending</option>
                  <option value="Pass recommended" ${interview.result === 'Pass recommended' ? 'selected' : ''}>Pass recommended</option>
                  <option value="Further review" ${interview.result === 'Further review' ? 'selected' : ''}>Further review</option>
                  <option value="Not selected" ${interview.result === 'Not selected' ? 'selected' : ''}>Not selected</option>
                </select>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style="width:28%;">Assessment Criterion</th>
                    <th style="width:22%;">Rating</th>
                    <th>Faculty Note</th>
                  </tr>
                </thead>
                <tbody>
                  ${course.interviewCriteria
                    .map((crit) => {
                      const saved = (interview.criteria && interview.criteria[crit.key]) || {
                        rating: 'Developing',
                        note: ''
                      };
                      return `
                        <tr>
                          <td><strong>${escapeHtml(crit.label)}</strong></td>
                          <td>
                            <label for="crit_rating_${escapeHtml(crit.key)}" class="skip-link">Rating for ${escapeHtml(crit.label)}</label>
                            <select id="crit_rating_${escapeHtml(crit.key)}" name="rating_${escapeHtml(crit.key)}">
                              ${['Strong', 'Developing', 'Needs support']
                                .map((r) => `<option value="${r}" ${saved.rating === r ? 'selected' : ''}>${r}</option>`)
                                .join('')}
                            </select>
                          </td>
                          <td>
                            <label for="crit_note_${escapeHtml(crit.key)}" class="skip-link">Note for ${escapeHtml(crit.label)}</label>
                            <input id="crit_note_${escapeHtml(crit.key)}" name="note_${escapeHtml(crit.key)}" type="text" maxlength="500"
                                   value="${escapeHtml(saved.note || '')}" placeholder="Observation during face-to-face interview...">
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>

            <div class="flex-between">
              <span class="muted">Students see only Scheduled/Completed status &amp; date, never ratings or selection outcome.</span>
              <button type="submit" class="btn btn-primary">Save Interview Evaluation</button>
            </div>
          </form>
        </section>
      </div>
    `;
  }

  window.PortalFacultyView = {
    renderFacultyDashboard,
    renderFacultyStudentDetail
  };
})();
