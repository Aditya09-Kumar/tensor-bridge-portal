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
      if (sortKey === 'selection') {
        const aSel = (a.interview && a.interview.result) || 'Pending';
        const bSel = (b.interview && b.interview.result) || 'Pending';
        return aSel.localeCompare(bSel) * dir;
      }
      return 0;
    });
  }

  function renderFacultyDashboard(facultyPayload, coursePayload, filterState, currentUser, teachersList, selectedStudentIds = []) {
    const { cohort, summary, students, cohorts = [], selectedCohortId = 'all' } = facultyPayload;
    const { course } = coursePayload;
    const { search, statusFilter, selectionFilter, sortKey, sortDir } = filterState || {};
    const checkedSet = new Set(Array.isArray(selectedStudentIds) ? selectedStudentIds : []);
    const isPrimary = Boolean(
      currentUser &&
        (currentUser.isPrimaryTeacher ||
          (currentUser.email && currentUser.email.toLowerCase() === 'bandaleaditya04567@gmail.com'))
    );
    const teachers = Array.isArray(teachersList) ? teachersList : [];
    const activeCohort =
      (selectedCohortId !== 'all' && cohorts.find((c) => c.id === selectedCohortId)) || cohort || cohorts[0] || {};
    const exportHref =
      selectedCohortId && selectedCohortId !== 'all'
        ? `/api/faculty/students/export.csv?cohortId=${encodeURIComponent(selectedCohortId)}`
        : '/api/faculty/students/export.csv';

    const completedSet = new Set(activeCohort.completedLectures || []);
    const overrides = activeCohort.levelOverrides || {};
    const nextPendingLecture = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((d) => !completedSet.has(d));

    const query = (search || '').trim().toLowerCase();
    let visible = students.filter((s) => {
      const matchesSearch =
        !query || s.name.toLowerCase().includes(query) || s.email.toLowerCase().includes(query);
      const matchesStatus = !statusFilter || s.status === statusFilter;
      const currentSel = (s.interview && s.interview.result) || '';
      const matchesSelection =
        !selectionFilter ||
        (selectionFilter === 'pending' ? !currentSel : currentSel === selectionFilter);
      return matchesSearch && matchesStatus && matchesSelection;
    });
    visible = sortStudents(visible, sortKey || 'name', sortDir || 'asc');
    const selectedOutcomeCount = students.filter(
      (s) => s.interview && s.interview.result === 'Pass recommended'
    ).length;
    const visibleCheckedCount = visible.filter((s) => checkedSet.has(s.id)).length;

    return `
      <div class="stack-lg">
        <div class="flex-between">
          <div>
            <h1 style="margin:0 0 4px; font-size:1.55rem; color:var(--color-heading);">Faculty Dashboard</h1>
            <p class="muted" style="margin:0;">${selectedCohortId === 'all' ? `All Cohorts (${cohorts.length})` : escapeHtml(activeCohort.name || '')} · Manage cohorts, lectures, level unlocks &amp; interviews</p>
          </div>
          <div class="flex-wrap">
            <a href="#/faculty/curriculum" class="btn btn-primary">Edit Syllabus &amp; Questions</a>
            <a href="${exportHref}" class="btn btn-secondary" download>Export Class CSV</a>
          </div>
        </div>

        <section class="card stack-md" aria-labelledby="cohort-mgmt-heading">
          <div class="flex-between">
            <div>
              <h2 id="cohort-mgmt-heading" class="section-title">Cohorts / Batches (${cohorts.length})</h2>
              <p class="muted" style="margin:0;">Run multiple cohorts with different student counts and independent level unlocks.</p>
            </div>
            <div class="flex-wrap" style="align-items:end;">
              <div class="form-group" style="min-width:220px;">
                <label for="faculty-cohort-select">Active View / Filter</label>
                <select id="faculty-cohort-select">
                  <option value="all" ${selectedCohortId === 'all' ? 'selected' : ''}>All Cohorts (${cohorts.reduce((sum, c) => sum + (c.studentCount || 0), 0)} students)</option>
                  ${cohorts
                    .map(
                      (c) =>
                        `<option value="${escapeHtml(c.id)}" ${selectedCohortId === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${c.studentCount || 0} students)</option>`
                    )
                    .join('')}
                </select>
              </div>
              ${
                selectedCohortId !== 'all' && cohorts.length > 1 && (activeCohort.studentCount || 0) === 0
                  ? `<button type="button" id="delete-cohort-btn" data-cohort-id="${escapeHtml(activeCohort.id)}" class="btn btn-danger btn-sm">Delete Empty Cohort</button>`
                  : ''
              }
            </div>
          </div>
          <form id="create-cohort-form" class="grid-3" style="align-items:end;">
            <div class="form-group">
              <label for="new-cohort-name">New Cohort Name</label>
              <input id="new-cohort-name" type="text" required placeholder="e.g. AI-Camp · Batch B">
            </div>
            <div class="form-group">
              <label for="new-cohort-code">Cohort Code (Optional)</label>
              <input id="new-cohort-code" type="text" placeholder="e.g. BATCH-B">
            </div>
            <div>
              <button type="submit" class="btn btn-navy">+ Create Cohort</button>
            </div>
          </form>
        </section>

        <section class="grid-4" aria-label="Cohort summary metrics">
          <div class="kpi-card">
            <p class="kpi-label">Total Students</p>
            <p class="kpi-value">${summary.totalStudents}</p>
            <p class="kpi-sub">Active bridge course cohort</p>
          </div>
          <div class="kpi-card is-green">
            <p class="kpi-label">Average Progress</p>
            <p class="kpi-value">${summary.avgProgress}%</p>
            <p class="kpi-sub">${summary.totalProblemsSolved || 0} total problems solved</p>
          </div>
          <div class="kpi-card is-cyan">
            <p class="kpi-label">Cohort XP &amp; Stars</p>
            <p class="kpi-value">${summary.avgXp || 0} XP</p>
            <p class="kpi-sub">Avg ${summary.avgStars || 0} &#9733; per student</p>
          </div>
          <div class="kpi-card is-warn">
            <p class="kpi-label">Needing Support</p>
            <p class="kpi-value">${summary.needingSupport}</p>
            <p class="kpi-sub">Students 1+ levels behind schedule</p>
          </div>
        </section>

        ${
          Array.isArray(summary.levelStats) && summary.levelStats.length > 0
            ? `<section class="card stack-md" aria-labelledby="cohort-level-stats-heading">
                 <div>
                   <h2 id="cohort-level-stats-heading" class="section-title">All-Students Stats by Level (Levels 1–10)</h2>
                   <p class="muted" style="margin:0;">Completion counts and average solved challenges (out of 6) across all registered students.</p>
                 </div>
                 <div class="table-wrap">
                   <table>
                     <thead>
                       <tr>
                         <th>Level</th>
                         <th>Topic</th>
                         <th>Students Completed</th>
                         <th>Avg Solved / 6</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${summary.levelStats
                         .map(
                           (ls) => `
                         <tr>
                           <td><strong>Level ${ls.level}</strong></td>
                           <td>${escapeHtml(ls.title)}</td>
                           <td>${ls.completedStudents} / ${summary.totalStudents}</td>
                           <td style="min-width:130px;">
                             <strong>${ls.avgSolved} / ${ls.totalPerLevel}</strong>
                             <div class="progress-track" style="height:6px; margin-top:4px;">
                               <div class="progress-fill" style="width:${ls.totalPerLevel ? Math.round((ls.avgSolved / ls.totalPerLevel) * 100) : 0}%;"></div>
                             </div>
                           </td>
                         </tr>
                       `
                         )
                         .join('')}
                     </tbody>
                   </table>
                 </div>
               </section>`
            : ''
        }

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
            <div class="flex-wrap" style="align-items:center;">
              <h2 id="class-table-heading" class="section-title">Class Roster (${visible.length} shown)</h2>
              <span class="status-badge status-ontrack">${selectedOutcomeCount} Selected</span>
            </div>
            ${
              students.some((s) => String(s.email || '').toLowerCase().endsWith('@tensorschool.org'))
                ? `<button type="button" id="remove-demo-students-btn" class="btn btn-danger btn-sm">Remove All Fake/Demo Students</button>`
                : ''
            }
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
              <label for="faculty-selection-filter">Filter by Selection</label>
              <select id="faculty-selection-filter">
                <option value="" ${!selectionFilter ? 'selected' : ''}>All Selections</option>
                <option value="Pass recommended" ${selectionFilter === 'Pass recommended' ? 'selected' : ''}>Selected (Pass)</option>
                <option value="Further review" ${selectionFilter === 'Further review' ? 'selected' : ''}>Further review</option>
                <option value="Not selected" ${selectionFilter === 'Not selected' ? 'selected' : ''}>Not selected</option>
                <option value="pending" ${selectionFilter === 'pending' ? 'selected' : ''}>Pending</option>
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
                <option value="selection" ${sortKey === 'selection' ? 'selected' : ''}>Selection</option>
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
            visible.length > 0
              ? `<div class="flex-between" style="padding:10px 12px; border:1px solid var(--color-border-light); border-radius:var(--radius-sm); background:var(--color-surface-alt);">
                   <span style="font-size:0.88rem; font-weight:600;">
                     Student Selection: <span id="selected-students-count">${checkedSet.size}</span> checked
                   </span>
                   <div class="flex-wrap" style="align-items:center;">
                     <label for="bulk-selection-result" class="skip-link">Bulk selection action</label>
                     <select id="bulk-selection-result" class="btn-sm" style="width:auto; min-width:170px; padding:5px 10px;">
                       <option value="Pass recommended">Mark Selected (Pass)</option>
                       <option value="Further review">Mark Further review</option>
                       <option value="Not selected">Mark Not selected</option>
                       <option value="">Reset to Pending</option>
                     </select>
                     <button type="button" id="bulk-selection-apply" class="btn btn-primary btn-sm" ${checkedSet.size === 0 ? 'disabled' : ''}>Apply to Selected</button>
                     ${
                       checkedSet.size > 0
                         ? '<button type="button" id="bulk-selection-clear" class="btn btn-secondary btn-sm">Clear</button>'
                         : ''
                     }
                   </div>
                 </div>`
              : ''
          }

          ${
            students.length === 0
              ? `<div class="callout">
                   <p style="margin:0;"><strong>No students registered yet.</strong> Students can create their own account from the <strong>Create Student Account</strong> page.</p>
                 </div>`
              : visible.length === 0
              ? `<div class="callout">
                   <p style="margin:0 0 8px;"><strong>No students match your current search or filter.</strong></p>
                   <button type="button" id="clear-faculty-filters" class="btn btn-secondary btn-sm">Clear Filters</button>
                 </div>`
              : `<div class="table-wrap">
                   <table>
                     <thead>
                       <tr>
                         <th style="width:36px;">
                           <input type="checkbox" id="select-all-students" aria-label="Select all visible students" ${visible.length > 0 && visibleCheckedCount === visible.length ? 'checked' : ''}>
                         </th>
                         <th>Name</th>
                         <th>Email</th>
                         <th>Cohort</th>
                         <th>Progress %</th>
                         <th>Problems</th>
                         <th>Levels / XP / &#9733;</th>
                         <th>Outcomes &amp; Badges</th>
                         <th>Streak</th>
                         <th>Interview</th>
                         <th>Selection</th>
                         <th>Last Activity</th>
                         <th>Status</th>
                         <th>Action</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${visible
                         .map(
                           (s) => {
                             const stuSelection = (s.interview && s.interview.result) || '';
                             return `
                         <tr>
                           <td>
                             <input type="checkbox" data-select-student="${escapeHtml(s.id)}" aria-label="Select ${escapeHtml(s.name)}" ${checkedSet.has(s.id) ? 'checked' : ''}>
                           </td>
                           <td><strong>${escapeHtml(s.name)}</strong></td>
                           <td>${escapeHtml(s.email)}</td>
                           <td>
                             <select class="btn-sm" style="width:auto; min-width:130px; padding:4px 8px;" data-move-student-cohort="${escapeHtml(s.id)}" aria-label="Cohort for ${escapeHtml(s.name)}">
                               ${cohorts
                                 .map(
                                   (c) =>
                                     `<option value="${escapeHtml(c.id)}" ${s.cohortId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                                 )
                                 .join('')}
                             </select>
                           </td>
                           <td style="min-width:115px;">
                             <strong>${s.progressPct}%</strong>
                             <div class="progress-track" style="height:7px; margin-top:4px;">
                               <div class="progress-fill" style="width:${s.progressPct}%;"></div>
                             </div>
                           </td>
                           <td>${s.solvedProblems}/${s.totalProblems}</td>
                           <td>L${s.completedLevelsCount}/10 · ${s.xp} XP · ${s.stars}&#9733;</td>
                           <td>${s.outcomesCompleted || 0}/${s.totalOutcomes || 6} · ${s.badgesCount || 0} badges</td>
                           <td>${s.streak || 0}d</td>
                           <td>${escapeHtml((s.interview && s.interview.status) || 'Not scheduled')}</td>
                           <td>
                             <select class="btn-sm" style="width:auto; min-width:145px; padding:4px 8px;" data-student-selection="${escapeHtml(s.id)}" aria-label="Selection for ${escapeHtml(s.name)}">
                               <option value="" ${!stuSelection ? 'selected' : ''}>Pending</option>
                               <option value="Pass recommended" ${stuSelection === 'Pass recommended' ? 'selected' : ''}>Selected (Pass)</option>
                               <option value="Further review" ${stuSelection === 'Further review' ? 'selected' : ''}>Further review</option>
                               <option value="Not selected" ${stuSelection === 'Not selected' ? 'selected' : ''}>Not selected</option>
                             </select>
                           </td>
                           <td style="white-space:nowrap;">${escapeHtml(s.lastActivity)}</td>
                           <td>${statusBadgeHtml(s.status)}</td>
                           <td>
                             <div class="flex-wrap">
                               <a href="#/faculty/student/${encodeURIComponent(s.id)}" class="btn btn-navy btn-sm">Open Detail</a>
                               <button type="button" class="btn btn-danger btn-sm" data-remove-student="${escapeHtml(s.id)}" data-student-name="${escapeHtml(s.name)}">Remove</button>
                             </div>
                           </td>
                         </tr>
                       `;
                           }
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

  function selectionBadgeHtml(result) {
    if (result === 'Pass recommended') {
      return '<span class="status-badge status-ontrack">&#10003; Selected</span>';
    }
    if (result === 'Not selected') {
      return '<span class="status-badge status-behind">&#10007; Not Selected</span>';
    }
    if (result === 'Further review') {
      return '<span class="status-badge status-support">Further Review</span>';
    }
    return '<span class="status-badge status-neutral">Selection: Pending</span>';
  }

  function renderFacultyStudentDetail(detailPayload, coursePayload, levelDetailsMap) {
    const { student, progress } = detailPayload;
    const { course } = coursePayload;
    const doneOutcomes = new Set(student.completedOutcomeIds || []);
    const explanations = student.programExplanations || {};
    const comments = student.facultyComments || [];
    const interview = student.interview || { status: 'Not scheduled', date: '', result: '', criteria: {} };
    const currentSelection = interview.result || '';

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
            ${selectionBadgeHtml(currentSelection)}
            <span class="status-badge status-cyan">${progress.progressPct}% Progress · ${progress.xp} XP · ${progress.stars}&#9733;</span>
          </div>
        </div>

        <section class="card stack-md" aria-labelledby="detail-selection-heading">
          <div class="flex-between">
            <div>
              <h2 id="detail-selection-heading" class="section-title">Student Selection (Selected / Not Selected)</h2>
              <p class="muted" style="margin:0;">Choose whether this student is selected for final recruitment (private faculty ratings and notes remain hidden).</p>
            </div>
            ${selectionBadgeHtml(currentSelection)}
          </div>
          <div class="flex-wrap">
            <button type="button"
              class="btn ${currentSelection === 'Pass recommended' ? 'btn-primary' : 'btn-secondary'}"
              data-detail-selection="Pass recommended"
              data-student-id="${escapeHtml(student.id)}">
              &#10003; Selected
            </button>
            <button type="button"
              class="btn ${currentSelection === 'Not selected' ? 'btn-danger' : 'btn-secondary'}"
              data-detail-selection="Not selected"
              data-student-id="${escapeHtml(student.id)}">
              &#10007; Not Selected
            </button>
            <button type="button"
              class="btn ${currentSelection === 'Further review' ? 'btn-navy' : 'btn-secondary'}"
              data-detail-selection="Further review"
              data-student-id="${escapeHtml(student.id)}">
              Further Review
            </button>
            ${
              currentSelection
                ? `<button type="button"
                     class="btn btn-secondary"
                     data-detail-selection=""
                     data-student-id="${escapeHtml(student.id)}">
                     Reset to Pending
                   </button>`
                : ''
            }
          </div>
        </section>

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
                  <option value="Pass recommended" ${interview.result === 'Pass recommended' ? 'selected' : ''}>Selected (Pass recommended)</option>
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
              <span class="muted">Students see their selection outcome and interview schedule, never private faculty ratings or notes.</span>
              <button type="submit" class="btn btn-primary">Save Interview Evaluation</button>
            </div>
          </form>
        </section>
      </div>
    `;
  }

  function renderFacultyCurriculum(curriculumPayload, selectedLevel = 1, editingProblemId = null) {
    const levels = (curriculumPayload && curriculumPayload.levels) || [];
    const allProblems = (curriculumPayload && curriculumPayload.problems) || [];
    const lvlNum = Number(selectedLevel) || 1;
    const lvlMeta = levels.find((l) => l.level === lvlNum) || { level: lvlNum, title: '', summary: '' };
    const lvlProblems = allProblems
      .filter((p) => p.level === lvlNum)
      .sort((a, b) => a.number - b.number);
    const editing = editingProblemId ? lvlProblems.find((p) => p.id === editingProblemId) : null;
    const activeType = editing ? editing.type : 'mc';

    return `
      <div class="stack-lg">
        <div class="flex-between">
          <div>
            <a href="#/faculty" class="btn btn-secondary btn-sm">&larr; Back to Faculty Dashboard</a>
            <h1 style="margin:10px 0 4px; font-size:1.55rem; color:var(--color-heading);">Syllabus &amp; Question Editor</h1>
            <p class="muted" style="margin:0;">Edit level titles, summaries, and questions across Levels 1 to 10.</p>
          </div>
          <div class="flex-wrap">
            ${levels
              .map(
                (l) => `
              <button type="button" class="tab-btn" data-curr-level="${l.level}"
                      aria-selected="${l.level === lvlNum ? 'true' : 'false'}">
                L${l.level}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <section class="card stack-md" aria-labelledby="edit-level-heading">
          <h2 id="edit-level-heading" class="section-title">Level ${lvlMeta.level} Syllabus Details</h2>
          <form id="edit-level-form" data-level="${lvlMeta.level}" class="stack-md">
            <div class="form-group">
              <label for="level-title-input">Level ${lvlMeta.level} Title</label>
              <input id="level-title-input" type="text" required minlength="3" value="${escapeHtml(lvlMeta.title)}">
            </div>
            <div class="form-group">
              <label for="level-summary-input">Level ${lvlMeta.level} Summary / Description</label>
              <textarea id="level-summary-input" required minlength="5">${escapeHtml(lvlMeta.summary)}</textarea>
            </div>
            <div>
              <button type="submit" class="btn btn-navy">Save Level ${lvlMeta.level} Syllabus</button>
            </div>
          </form>
        </section>

        <section class="card stack-md" aria-labelledby="curr-questions-heading">
          <div class="flex-between">
            <div>
              <h2 id="curr-questions-heading" class="section-title">Level ${lvlMeta.level} Questions (${lvlProblems.length})</h2>
              <p class="muted" style="margin:0;">Changes update student challenges immediately.</p>
            </div>
          </div>

          ${
            lvlProblems.length === 0
              ? '<div class="callout"><p style="margin:0;">No questions in this level yet. Add one below.</p></div>'
              : `<div class="stack-md">
                  ${lvlProblems
                    .map(
                      (p) => `
                    <article class="problem-card">
                      <div class="flex-between">
                        <div class="flex-wrap">
                          <strong>Question ${p.number}</strong>
                          ${difficultyBadgeHtml(p.difficulty)}
                          <span class="status-badge status-neutral">${escapeHtml(p.type)}</span>
                        </div>
                        <div class="flex-wrap">
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-curr-problem="${escapeHtml(p.id)}">Edit</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-delete-curr-problem="${escapeHtml(p.id)}">Delete</button>
                        </div>
                      </div>
                      <p style="margin:0; font-weight:600; color:var(--color-heading);">${escapeHtml(p.prompt)}</p>
                      ${p.code ? `<pre class="code-snippet"><code>${escapeHtml(p.code)}</code></pre>` : ''}
                      <div class="muted" style="font-size:0.84rem;">
                        ${
                          p.type === 'mc'
                            ? `Options: ${(p.choices || []).map((c, idx) => `${idx === p.answer ? '<strong>[' + idx + ' ✓]</strong>' : '[' + idx + ']'} ${escapeHtml(c)}`).join(' · ')}`
                            : p.type === 'fill' || p.type === 'fix'
                            ? `Accepted: ${escapeHtml((p.accepted || []).join(', '))}`
                            : p.type === 'predict'
                            ? `Expected output: <code>${escapeHtml(p.output || '')}</code>`
                            : `Required patterns: <code>${escapeHtml((p.must || []).join(' , '))}</code>`
                        }
                      </div>
                    </article>
                  `
                    )
                    .join('')}
                </div>`
          }
        </section>

        <section class="card stack-md" aria-labelledby="problem-editor-heading">
          <div class="flex-between">
            <h2 id="problem-editor-heading" class="section-title">
              ${editing ? `Edit Question ${editing.number} (Level ${lvlMeta.level})` : `Add New Question to Level ${lvlMeta.level}`}
            </h2>
            ${editing ? '<button type="button" id="cancel-edit-problem-btn" class="btn btn-secondary btn-sm">Cancel Edit</button>' : ''}
          </div>
          <form id="curriculum-problem-form" data-level="${lvlMeta.level}" data-editing-id="${editing ? escapeHtml(editing.id) : ''}" class="stack-md">
            <div class="grid-2">
              <div class="form-group">
                <label for="curr-prob-difficulty">Difficulty</label>
                <select id="curr-prob-difficulty">
                  <option value="Easy" ${editing && editing.difficulty === 'Easy' ? 'selected' : ''}>Easy</option>
                  <option value="Medium" ${editing && editing.difficulty === 'Medium' ? 'selected' : ''}>Medium</option>
                  <option value="Difficult" ${editing && editing.difficulty === 'Difficult' ? 'selected' : ''}>Hard</option>
                </select>
              </div>
              <div class="form-group">
                <label for="curr-prob-type">Question Type</label>
                <select id="curr-prob-type">
                  <option value="mc" ${activeType === 'mc' ? 'selected' : ''}>Multiple Choice (mc)</option>
                  <option value="fill" ${activeType === 'fill' ? 'selected' : ''}>Fill in the Blank (fill)</option>
                  <option value="fix" ${activeType === 'fix' ? 'selected' : ''}>Find the Bug (fix)</option>
                  <option value="predict" ${activeType === 'predict' ? 'selected' : ''}>Predict Output (predict)</option>
                  <option value="write" ${activeType === 'write' ? 'selected' : ''}>Write C++ Program (write)</option>
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="curr-prob-prompt">Question Prompt</label>
              <textarea id="curr-prob-prompt" required minlength="5" placeholder="Enter the question prompt...">${editing ? escapeHtml(editing.prompt) : ''}</textarea>
            </div>

            <div class="form-group">
              <label for="curr-prob-code">C++ Code Snippet (optional)</label>
              <textarea id="curr-prob-code" class="code-textarea" spellcheck="false" placeholder="Optional starter or trace code...">${editing && editing.code ? escapeHtml(editing.code) : ''}</textarea>
            </div>

            <div id="curr-type-mc" class="stack-md" style="display:${activeType === 'mc' ? 'flex' : 'none'};">
              <div class="form-group">
                <label for="curr-prob-choices">Multiple Choice Options (one per line)</label>
                <textarea id="curr-prob-choices" placeholder="Option 0&#10;Option 1&#10;Option 2">${editing && Array.isArray(editing.choices) ? escapeHtml(editing.choices.join('\n')) : ''}</textarea>
              </div>
              <div class="form-group">
                <label for="curr-prob-mc-answer">Correct Option Index (0 for first line, 1 for second, etc.)</label>
                <input id="curr-prob-mc-answer" type="text" value="${editing && editing.answer !== undefined ? editing.answer : 0}">
              </div>
            </div>

            <div id="curr-type-accepted" class="form-group" style="display:${activeType === 'fill' || activeType === 'fix' ? 'flex' : 'none'};">
              <label for="curr-prob-accepted">Accepted Answers (one per line)</label>
              <textarea id="curr-prob-accepted" class="code-textarea" spellcheck="false" placeholder="Exact accepted answers, one per line...">${editing && Array.isArray(editing.accepted) ? escapeHtml(editing.accepted.join('\n')) : ''}</textarea>
            </div>

            <div id="curr-type-predict" class="form-group" style="display:${activeType === 'predict' ? 'flex' : 'none'};">
              <label for="curr-prob-output">Expected Exact Output</label>
              <textarea id="curr-prob-output" class="code-textarea" spellcheck="false" placeholder="Exact stdout lines...">${editing && editing.output ? escapeHtml(editing.output) : ''}</textarea>
            </div>

            <div id="curr-type-write" class="form-group" style="display:${activeType === 'write' ? 'flex' : 'none'};">
              <label for="curr-prob-must">Required C++ Patterns / Keywords (one regex per line)</label>
              <textarea id="curr-prob-must" class="code-textarea" spellcheck="false" placeholder="#include\\s*<iostream>&#10;int\\s+main\\s*\\(&#10;cout\\s*<<">${editing && Array.isArray(editing.must) ? escapeHtml(editing.must.join('\n')) : ''}</textarea>
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label for="curr-prob-hint">Hint</label>
                <input id="curr-prob-hint" type="text" value="${editing && editing.hint ? escapeHtml(editing.hint) : ''}" placeholder="Helpful beginner hint...">
              </div>
              <div class="form-group">
                <label for="curr-prob-explanation">Explanation (shown after solving)</label>
                <input id="curr-prob-explanation" type="text" value="${editing && editing.explanation ? escapeHtml(editing.explanation) : ''}" placeholder="Why this answer is right...">
              </div>
            </div>

            <div>
              <button type="submit" class="btn btn-primary">${editing ? 'Save Question Changes' : 'Add Question to Level'}</button>
            </div>
          </form>
        </section>
      </div>
    `;
  }

  window.PortalFacultyView = {
    renderFacultyDashboard,
    renderFacultyStudentDetail,
    renderFacultyCurriculum
  };
})();
