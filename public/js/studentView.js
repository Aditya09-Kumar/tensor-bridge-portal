(function () {
  const { escapeHtml, difficultyBadgeHtml } = window.PortalApi;
  const { renderProblemsPerLevelChart } = window.PortalCharts;

  const TYPE_LABELS = {
    mc: 'Multiple Choice',
    fill: 'Fill in the Blank',
    fix: 'Find the Bug',
    predict: 'Predict the Output',
    write: 'Write C++ Program'
  };

  function formatInterviewStatusText(interview) {
    if (!interview || !interview.status || interview.status === 'Not scheduled') {
      return 'Not scheduled';
    }
    if (interview.status === 'Scheduled') {
      return interview.date ? `Scheduled (${interview.date})` : 'Scheduled';
    }
    if (interview.status === 'Completed') {
      return interview.date ? `Completed (${interview.date})` : 'Completed';
    }
    return interview.status;
  }

  function renderLevelStatePill(item) {
    if (item.status === 'completed') return '<span class="status-badge status-ontrack">&#10003; Completed</span>';
    if (item.status === 'in-progress') return '<span class="status-badge status-cyan">&#9654; In Progress</span>';
    if (item.status === 'available') return '<span class="status-badge status-cyan">&#9654; Open</span>';
    return '<span class="status-badge status-neutral">&#128274; Locked</span>';
  }

  function formatSelectionStatus(result) {
    if (result === 'Pass recommended') {
      return {
        label: 'Selected',
        cardClass: 'is-green',
        badgeHtml: '<span class="status-badge status-ontrack">&#10003; Selected</span>'
      };
    }
    if (result === 'Not selected') {
      return {
        label: 'Not Selected',
        cardClass: 'is-warn',
        badgeHtml: '<span class="status-badge status-behind">&#10007; Not Selected</span>'
      };
    }
    if (result === 'Further review') {
      return {
        label: 'Further Review',
        cardClass: 'is-warn',
        badgeHtml: '<span class="status-badge status-support">Further Review</span>'
      };
    }
    return {
      label: 'Pending',
      cardClass: 'is-warn',
      badgeHtml: ''
    };
  }

  function renderStudentDashboard(data, coursePayload) {
    const { student, progress, cohort } = data;
    const { course } = coursePayload;
    const doneOutcomes = new Set(student.completedOutcomeIds || []);
    const earnedBadgeNames = new Set((progress.badges || []).map((b) => b.name));
    const comments = student.facultyComments || [];
    const selectionInfo = formatSelectionStatus(student.interview && student.interview.result);

    const levelsList = Array.isArray(progress && progress.levels) ? progress.levels : [];
    const activeLevelObj =
      levelsList.find((l) => l.status === 'in-progress') ||
      levelsList.find((l) => l.status === 'available') ||
      levelsList[Math.max(0, (progress.completedLevelsCount || 1) - 1)] ||
      levelsList[0] ||
      { level: 1 };

    return `
      <div class="stack-lg">
        <section class="quest-hud" aria-label="Student quest overview banner">
          <div>
            <span class="hero-eyebrow">${escapeHtml(cohort.name)} · Lecture Day ${cohort.currentDay} of 10</span>
            <h1 style="margin:0 0 6px; font-size:1.6rem;">Welcome, ${escapeHtml(student.name)}</h1>
            <p style="margin:0; color:#CBD5E1; font-size:0.9rem;">
              ${escapeHtml(student.email)}${selectionInfo.badgeHtml ? ` · ${selectionInfo.badgeHtml}` : ''}
            </p>
          </div>

          <div class="hud-stats">
            <div class="hud-pill">
              <span class="hud-pill-label">Total XP</span>
              <span class="hud-pill-val">${progress.xp} XP</span>
            </div>
            <div class="hud-pill">
              <span class="hud-pill-label">Stars Earned</span>
              <span class="hud-pill-val">${progress.stars} / ${progress.maxStars} &#9733;</span>
            </div>
            <div class="hud-pill">
              <span class="hud-pill-label">Streak</span>
              <span class="hud-pill-val">${progress.streak}d</span>
            </div>
            <a href="#/student/level/${activeLevelObj.level}" class="btn btn-primary" style="align-self:center;">
              Play Level ${activeLevelObj.level}
            </a>
          </div>
        </section>

        <section class="grid-3" aria-label="Progress summary metrics">
          <div class="kpi-card is-green">
            <p class="kpi-label">Overall Progress</p>
            <p class="kpi-value">${progress.progressPct}%</p>
            <div class="progress-track" style="margin-top:8px;" role="progressbar"
                 aria-valuenow="${progress.progressPct}" aria-valuemin="0" aria-valuemax="100"
                 aria-label="Overall course progress">
              <div class="progress-fill" style="width:${progress.progressPct}%;"></div>
            </div>
            <p class="kpi-sub">${progress.solvedProblems}/${progress.totalProblems} problems · ${progress.outcomesCompleted}/${progress.totalOutcomes} outcomes</p>
          </div>

          <div class="kpi-card is-cyan">
            <p class="kpi-label">Levels Completed</p>
            <p class="kpi-value">${progress.completedLevelsCount} / 10</p>
            <p class="kpi-sub">${(cohort.completedLectures || []).length} of 10 class lectures delivered</p>
          </div>

          <div class="kpi-card ${selectionInfo.cardClass}">
            <p class="kpi-label">Selection &amp; Interview Status</p>
            <p class="kpi-value" style="font-size:1.15rem; margin-top:4px;">
              ${selectionInfo.badgeHtml || escapeHtml(formatInterviewStatusText(student.interview))}
            </p>
            <p class="kpi-sub">
              ${
                selectionInfo.badgeHtml
                  ? `Interview: ${escapeHtml(formatInterviewStatusText(student.interview))}`
                  : 'Selection: Pending'
              }
            </p>
          </div>
        </section>

        <section class="card stack-md" aria-labelledby="quest-map-heading">
          <div class="flex-between">
            <div>
              <h2 id="quest-map-heading" class="section-title">10-Level C++ Quest Map</h2>
              <p class="muted" style="margin:0;">Every level has 6 graded problems (2 Easy · 2 Medium · 2 Hard). Unlock levels after lectures or switch to Self-Paced mode.</p>
            </div>
            <div class="flex-wrap">
              ${
                student.selfPacedUnlock
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-toggle-unlock-all="false">Use Lecture Locks</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-toggle-unlock-all="true">Unlock All 10 Levels</button>`
              }
            </div>
          </div>

          <div class="level-grid">
            ${levelsList
              .map((item) => {
                const stateCls =
                  item.status === 'completed'
                    ? 'is-completed'
                    : item.status === 'in-progress'
                    ? 'is-in-progress'
                    : item.status === 'available'
                    ? 'is-available'
                    : 'is-locked';
                const starsText = item.stars ? '★'.repeat(item.stars) + '☆'.repeat(3 - item.stars) : '';
                return `
                  <button
                    type="button"
                    class="level-card ${stateCls}"
                    data-open-level="${item.level}"
                    aria-label="Level ${item.level}: ${escapeHtml(item.title)}, ${escapeHtml(item.status)}"
                  >
                    <div class="flex-between" style="width:100%;">
                      <strong style="color:var(--color-heading); font-size:0.98rem;">Level ${item.level}</strong>
                      <span class="muted" style="font-size:0.78rem; font-weight:700;">${item.done}/${item.total}</span>
                    </div>
                    <div style="font-size:0.84rem; color:var(--color-text);">${escapeHtml(item.title)}</div>
                    <div class="muted" style="font-size:0.74rem;">2 Easy · 2 Med · 2 Hard</div>
                    <div class="progress-track" style="height:6px;">
                      <div class="progress-fill" style="width:${item.total ? Math.round((item.done / item.total) * 100) : 0}%;"></div>
                    </div>
                    ${starsText ? `<div class="star-row" aria-label="${item.stars} stars earned">${starsText}</div>` : ''}
                    ${renderLevelStatePill(item)}
                    ${item.lockReason ? `<div class="muted" style="font-size:0.74rem;">${escapeHtml(item.lockReason)}</div>` : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="chart-heading">
            <div>
              <h2 id="chart-heading" class="section-title">Problems Solved Per Level</h2>
              <p class="muted" style="margin:0;">6 challenges per level across all 10 levels, with earned completion stars.</p>
            </div>
            ${renderProblemsPerLevelChart(progress.problemsPerLevel)}
            <div>
              <strong style="display:block; font-size:0.9rem; margin-bottom:8px; color:var(--color-heading);">Earned Quest Badges</strong>
              <div class="badge-shelf">
                ${progress.allBadges
                  .map(
                    (b) => `
                  <span class="badge-pill ${earnedBadgeNames.has(b.name) ? 'earned' : 'unearned'}">
                    ${earnedBadgeNames.has(b.name) ? '&#127942; ' : ''}${escapeHtml(b.name)} (L${b.level})
                  </span>
                `
                  )
                  .join('')}
              </div>
            </div>
          </section>

          <section class="card stack-md" aria-labelledby="outcomes-heading">
            <div>
              <h2 id="outcomes-heading" class="section-title">Learning Outcomes Checklist</h2>
              <p class="muted" style="margin:0;">Tick each outcome as you achieve it.</p>
            </div>
            <div class="stack-md" style="gap:8px;">
              ${(Array.isArray(course && course.learningOutcomes) ? course.learningOutcomes : [])
                .map(
                  (lo) => `
                <label class="check-row">
                  <input
                    type="checkbox"
                    data-outcome-toggle="${escapeHtml(lo.id)}"
                    ${doneOutcomes.has(lo.id) ? 'checked' : ''}
                  >
                  <span>${escapeHtml(lo.text)}</span>
                </label>
              `
                )
                .join('')}
            </div>
          </section>
        </div>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="practical-list-heading">
            <h2 id="practical-list-heading" class="section-title">8 Core Practical Exercises</h2>
            <p class="muted" style="margin:0;">Completed automatically when you solve the coding challenges in Levels 1, 3, 5, and 8.</p>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>#</th><th>Exercise</th><th>Level</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${progress.practicalChecklist
                    .map(
                      (ex) => `
                    <tr>
                      <td>${ex.number}</td>
                      <td>${escapeHtml(ex.title)}</td>
                      <td><button type="button" class="btn btn-secondary btn-sm" data-open-level="${ex.level}">Level ${ex.level}</button></td>
                      <td>
                        ${
                          ex.completed
                            ? '<span class="status-badge status-ontrack">&#10003; Completed</span>'
                            : '<span class="status-badge status-neutral">Pending</span>'
                        }
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="card stack-md" aria-labelledby="comments-heading">
            <h2 id="comments-heading" class="section-title">Faculty Feedback</h2>
            ${
              comments.length === 0
                ? '<div class="callout"><p style="margin:0;">No faculty feedback posted yet.</p></div>'
                : `<div class="stack-md" style="gap:10px;">
                    ${comments
                      .map(
                        (c) => `
                      <div style="padding:12px; border:1px solid var(--color-border-light); border-left:4px solid var(--color-cyan); border-radius:var(--radius-sm); background:var(--color-surface-alt);">
                        <div class="flex-between" style="margin-bottom:4px;">
                          <strong>${escapeHtml(c.author)}</strong>
                          <span class="muted" style="font-size:0.78rem;">${escapeHtml(c.createdAt)}</span>
                        </div>
                        <p style="margin:0;">${escapeHtml(c.text)}</p>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
            }
          </section>
        </div>

        <section class="card stack-md" aria-labelledby="student-contact-heading">
          <div class="flex-between">
            <div>
              <h2 id="student-contact-heading" class="section-title">Instructor Contact &amp; Support</h2>
              <p class="muted" style="margin:0;">Reach out for assistance with exercises, level unlocks, or interview scheduling.</p>
            </div>
            <div class="flex-wrap">
              <a href="mailto:bandaleaditya04567@gmail.com" class="btn btn-secondary btn-sm">bandaleaditya04567@gmail.com</a>
              <a href="tel:7569939909" class="btn btn-secondary btn-sm">7569939909</a>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function renderProblemInput(p) {
    const disabled = p.status === 'correct' ? 'disabled' : '';
    if (p.type === 'mc') {
      return `
        <div class="stack-md" style="gap:8px;" role="radiogroup" aria-label="Answer options for problem ${p.number}">
          ${(p.choices || [])
            .map(
              (choice, idx) => `
            <label class="check-row">
              <input type="radio" name="ans_${escapeHtml(p.id)}" value="${idx}" ${disabled}>
              <span>${escapeHtml(choice)}</span>
            </label>
          `
            )
            .join('')}
        </div>
      `;
    }
    if (p.type === 'fill' || p.type === 'fix') {
      return `
        <div class="form-group">
          <label for="ans_${escapeHtml(p.id)}">Your C++ fix or missing code</label>
          <input id="ans_${escapeHtml(p.id)}" name="answer" type="text" autocomplete="off" ${disabled}
                 placeholder="Type your C++ code answer...">
        </div>
      `;
    }
    if (p.type === 'predict') {
      return `
        <div class="form-group">
          <label for="ans_${escapeHtml(p.id)}">Program output</label>
          <textarea id="ans_${escapeHtml(p.id)}" name="answer" spellcheck="false" ${disabled}
                    placeholder="Type the exact output line by line..."></textarea>
        </div>
      `;
    }
    return `
      <div class="form-group">
        <div class="flex-between">
          <label for="ans_${escapeHtml(p.id)}">Write your C++ program</label>
          ${
            p.status !== 'correct'
              ? `<button type="button" class="btn btn-secondary btn-sm" data-load-template="ans_${escapeHtml(p.id)}">Load Starter Template</button>`
              : ''
          }
        </div>
        <textarea id="ans_${escapeHtml(p.id)}" name="answer" class="code-textarea" spellcheck="false" ${disabled}
                  placeholder="#include <iostream>&#10;using namespace std;&#10;&#10;int main() {&#10;    &#10;    return 0;&#10;}"></textarea>
      </div>
    `;
  }

  function renderStudentLevel(levelPayload, studentPayload) {
    const { level: lvlMeta, levelProgress, unlocked, lockReason, problems, explanation } = levelPayload;
    const { progress, student } = studentPayload;
    const watermarkEmail = (student && student.email) || 'Tensor School Student';

    const prevLvl = lvlMeta.level > 1 ? lvlMeta.level - 1 : null;
    const nextLvl = lvlMeta.level < 10 ? lvlMeta.level + 1 : null;

    return `
      <div class="stack-lg">
        <div class="flex-between">
          <div>
            <a href="#/student" class="btn btn-secondary btn-sm">&larr; Back to Quest Map</a>
          </div>
          <div class="flex-wrap">
            ${progress.levels
              .map((l) => {
                const active = l.level === lvlMeta.level;
                return `<button type="button" class="tab-btn" data-open-level="${l.level}"
                  aria-selected="${active ? 'true' : 'false'}">
                  L${l.level}${l.complete ? ' ★' : !l.unlocked ? ' 🔒' : ''}
                </button>`;
              })
              .join('')}
          </div>
        </div>

        <section class="card stack-md">
          <div class="flex-between">
            <div>
              <span class="status-badge status-cyan">${escapeHtml(lvlMeta.weekTitle)} · Level ${lvlMeta.level} of 10</span>
              <h1 style="margin:8px 0 4px; font-size:1.5rem; color:var(--color-heading);">${escapeHtml(lvlMeta.title)}</h1>
              <p class="muted" style="margin:0;">${escapeHtml(lvlMeta.summary)}</p>
            </div>
            <div class="flex-wrap">
              ${renderLevelStatePill(levelProgress)}
              <span class="status-badge status-neutral">${levelProgress.done} / ${levelProgress.total} Solved</span>
            </div>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${levelProgress.total ? Math.round((levelProgress.done / levelProgress.total) * 100) : 0}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill" style="width:${levelProgress.total ? Math.round((levelProgress.done / levelProgress.total) * 100) : 0}%;"></div>
          </div>
        </section>

        ${
          !unlocked
            ? `<section class="card stack-md">
                 <div class="callout callout-warn">
                   <strong>Level ${lvlMeta.level} is Currently Locked</strong><br>
                   ${escapeHtml(lockReason || 'Next level unlocks after completing the previous level and attending its classroom lecture.')}
                 </div>
                 <div class="flex-wrap">
                   <button type="button" class="btn btn-primary btn-sm" data-unlock-single="${lvlMeta.level}">Unlock Level ${lvlMeta.level} Now</button>
                   <button type="button" class="btn btn-navy btn-sm" data-toggle-unlock-all="true">Unlock All 10 Levels</button>
                 </div>
                 <div class="table-wrap">
                   <table>
                     <thead><tr><th>Unlock Requirement</th><th>Current State</th></tr></thead>
                     <tbody>
                       <tr>
                         <td>1. Classroom lecture for Level ${lvlMeta.level} delivered</td>
                         <td>${levelProgress.lectureCompleted ? '<span class="status-badge status-ontrack">&#10003; Lecture Completed</span>' : '<span class="status-badge status-neutral">Waiting for Lecture</span>'}</td>
                       </tr>
                       ${
                         lvlMeta.level > 1
                           ? (() => {
                               const prevLevel = progress.levels.find((l) => l.level === lvlMeta.level - 1) || {
                                 complete: false,
                                 done: 0,
                                 total: 6
                               };
                               return `<tr>
                                 <td>2. Previous Level (Level ${lvlMeta.level - 1}) all ${prevLevel.total || 6} challenges solved</td>
                                 <td>${prevLevel.complete ? '<span class="status-badge status-ontrack">&#10003; Completed</span>' : `<span class="status-badge status-support">In Progress (${prevLevel.done}/${prevLevel.total || 6})</span>`}</td>
                               </tr>`;
                             })()
                           : ''
                       }
                     </tbody>
                   </table>
                 </div>
               </section>`
            : `
              <section class="card stack-md" aria-labelledby="logic-heading">
                <h2 id="logic-heading" class="section-title">Logical Thinking 5-Step Checklist</h2>
                <p class="muted" style="margin:0;">Apply these steps before writing your Level ${lvlMeta.level} solutions:</p>
                <ol style="margin:0; padding-left:20px; font-size:0.9rem; display:flex; flex-direction:column; gap:5px;">
                  ${(Array.isArray(lvlMeta.logicalSteps) ? lvlMeta.logicalSteps : []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                </ol>
              </section>

              <section class="stack-md protected-arena" data-protected-arena="true" aria-labelledby="arena-heading">
                <div class="flex-between">
                  <div>
                    <h2 id="arena-heading" class="section-title">Level ${lvlMeta.level} Challenges (2 Easy · 2 Medium · 2 Hard)</h2>
                    <p class="muted" style="margin:0;"><strong>Easy:</strong> Understand the concept · <strong>Medium:</strong> Apply the concept · <strong>Hard:</strong> Think independently and solve a slightly challenging problem.</p>
                    <p class="muted" style="margin:4px 0 0;">+20 XP per solved challenge, +10 XP bonus on first try, -1 XP per hint.</p>
                  </div>
                </div>

                ${problems
                  .map(
                    (p) => `
                  <article class="problem-card ${p.status === 'correct' ? 'is-solved' : ''}" id="card_${escapeHtml(p.id)}">
                    <div class="arena-watermark" aria-hidden="true">${escapeHtml(watermarkEmail)}</div>
                    <div class="flex-between">
                      <div class="flex-wrap">
                        <strong>Challenge ${p.number} of ${problems.length || 6}</strong>
                        ${difficultyBadgeHtml(p.difficulty)}
                        <span class="status-badge status-neutral">${escapeHtml(TYPE_LABELS[p.type] || p.type)}</span>
                      </div>
                      <span>
                        ${
                          p.status === 'correct'
                            ? `<span class="status-badge status-ontrack">&#10003; Solved${p.firstTry ? ' (First Try +10 XP)' : ''}</span>`
                            : p.status === 'tried'
                            ? `<span class="status-badge status-support">Tried (${p.attempts})</span>`
                            : '<span class="status-badge status-cyan">New</span>'
                        }
                      </span>
                    </div>

                    <p style="margin:0; font-size:1rem; font-weight:600; color:var(--color-heading);">${escapeHtml(p.prompt)}</p>

                    ${
                      p.code
                        ? `<div class="code-block-wrap">
                             <div class="flex-between" style="margin-bottom:6px;">
                               <span class="muted" style="font-size:0.78rem;">C++ Snippet (Read-Only)</span>
                             </div>
                             <pre class="code-snippet" id="code_${escapeHtml(p.id)}"><code>${escapeHtml(p.code)}</code></pre>
                           </div>`
                        : ''
                    }

                    <form class="problem-submit-form stack-md" data-problem-id="${escapeHtml(p.id)}" data-problem-type="${escapeHtml(p.type)}">
                      ${renderProblemInput(p)}
                      <div class="flex-wrap">
                        <button type="submit" class="btn btn-primary" ${p.status === 'correct' ? 'disabled' : ''}>
                          ${p.status === 'correct' ? 'Solved' : 'Check Answer'}
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-hint-problem="${escapeHtml(p.id)}" ${p.status === 'correct' ? 'disabled' : ''}>
                          ${p.hint ? 'Hint Shown' : 'Show Hint (-1 XP)'}
                        </button>
                      </div>
                    </form>

                    ${p.hint ? `<div class="callout"><strong>Hint:</strong> ${escapeHtml(p.hint)}</div>` : ''}
                    ${p.explanation ? `<div class="callout" style="border-left-color:var(--color-green); background:var(--color-green-bg);"><strong>Explanation:</strong> ${escapeHtml(p.explanation)}</div>` : ''}
                    <div id="feedback_${escapeHtml(p.id)}" aria-live="polite"></div>
                  </article>
                `
                  )
                  .join('')}
              </section>

              <section class="card stack-md" aria-labelledby="explain-heading">
                <div>
                  <h2 id="explain-heading" class="section-title">Explain Your Program (Level ${lvlMeta.level})</h2>
                  <p class="muted" style="margin:0;">Explain what your Difficult challenge program does step by step.</p>
                </div>
                <form id="explanation-form" data-level="${lvlMeta.level}" class="stack-md">
                  <div class="form-group">
                    <label for="explanation-text">Your Level ${lvlMeta.level} Program Explanation (up to 1500 characters)</label>
                    <textarea id="explanation-text" name="explanation" maxlength="1500"
                              placeholder="Example: My program reads two integers using cin, adds them into sum, and prints the total using cout...">${escapeHtml(explanation)}</textarea>
                  </div>
                  <div class="flex-between">
                    <span id="explanation-count" class="muted">${explanation.length} / 1500 characters</span>
                    <button type="submit" class="btn btn-navy">Save Explanation</button>
                  </div>
                </form>
              </section>

              <div class="flex-between">
                <div>
                  ${prevLvl ? `<button type="button" class="btn btn-secondary" data-open-level="${prevLvl}">&larr; Level ${prevLvl}</button>` : ''}
                </div>
                <div>
                  ${nextLvl ? `<button type="button" class="btn btn-primary" data-open-level="${nextLvl}">Level ${nextLvl} &rarr;</button>` : '<a href="#/student" class="btn btn-primary">Back to Quest Map</a>'}
                </div>
              </div>
            `
        }
      </div>
    `;
  }

  window.PortalStudentView = { renderStudentDashboard, renderStudentLevel };
})();
