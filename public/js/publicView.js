(function () {
  const { escapeHtml } = window.PortalApi;

  function renderHome(coursePayload, currentUser) {
    const { course, cohort } = coursePayload;
    const p = course.programme;

    const ctaHref = currentUser
      ? currentUser.role === 'faculty'
        ? '#/faculty'
        : '#/student'
      : '#/login';
    const ctaText = currentUser ? 'Open My Quest Dashboard' : 'Sign In to Start';

    const week1Levels = course.levels.filter((l) => l.week === 1);
    const week2Levels = course.levels.filter((l) => l.week === 2);
    const lectureCount = (cohort.completedLectures || []).length;

    return `
      <div class="stack-lg">
        <section class="hero-card" aria-labelledby="hero-heading">
          <div>
            <span class="hero-eyebrow">Tensor School · C++ &amp; Logical Thinking Bridge Course</span>
            <h1 id="hero-heading">Your First Step into Programming</h1>
            <p class="hero-lead">
              Learn C++ fundamentals, build logical thinking, and prepare for your personal interview.
            </p>
            <div class="hero-facts">
              <span class="hero-chip">10 Levels · 60 Challenges</span>
              <span class="hero-chip">2 Easy · 2 Medium · 2 Hard per Level</span>
              <span class="hero-chip">Progressive &amp; Self-Paced Unlock</span>
              <span class="hero-chip">XP, Stars &amp; Badges</span>
            </div>
            <div class="flex-wrap">
              <a href="${ctaHref}" class="btn btn-primary">${ctaText}</a>
              ${!currentUser ? '<a href="#/register" class="btn btn-header-ghost">Create Student Account</a>' : ''}
              <a href="#course-syllabus" class="btn btn-header-ghost">Explore 10-Level Map</a>
            </div>
          </div>
        </section>

        <section class="card stack-md" aria-labelledby="flow-heading">
          <div>
            <h2 id="flow-heading" class="section-title">Programme Progression Pathway</h2>
            <p class="muted">From AI-Camp entry through 10 structured C++ levels to personal interview evaluation.</p>
          </div>
          <div class="flow-diagram">
            ${p.flowSteps
              .map(
                (step, i) => `
              <div class="flow-step">
                <div class="flow-step-num">Stage ${i + 1}</div>
                <p class="flow-step-title">${escapeHtml(step)}</p>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="callout callout-warn">
            <strong>Selection Policy:</strong> ${escapeHtml(p.recruitmentNote)} ${escapeHtml(p.finalSelection)}
          </div>
        </section>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="overview-heading">
            <h2 id="overview-heading" class="section-title">Programme Overview</h2>
            <div class="table-wrap">
              <table>
                <tbody>
                  <tr><th>Language &amp; Level</th><td>${escapeHtml(p.language)} · ${escapeHtml(p.level)}</td></tr>
                  <tr><th>Level Format</th><td>6 Problems per Level (2 Easy · 2 Medium · 2 Hard) + Explain Your Program</td></tr>
                  <tr><th>Teaching Method</th><td>${escapeHtml(p.teachingMethod)}</td></tr>
                  <tr><th>Final Selection</th><td>${escapeHtml(p.finalSelection)}</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card stack-md" aria-labelledby="objectives-heading">
            <h2 id="objectives-heading" class="section-title">Programme Objectives</h2>
            <ul style="margin:0; padding-left:20px; display:flex; flex-direction:column; gap:8px;">
              ${course.objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
            </ul>
          </section>
        </div>

        <section id="course-syllabus" class="card stack-md" aria-labelledby="syllabus-heading">
          <div class="flex-between">
            <div>
              <h2 id="syllabus-heading" class="section-title">10-Level Quest Roadmap</h2>
              <p class="muted">Every level has 6 beginner-friendly challenges designed step by step. Select any level to begin:</p>
            </div>
            <span class="status-badge status-cyan">Lectures Completed: ${lectureCount} of 10</span>
          </div>

          <div class="grid-3">
            <div class="callout" style="border-left-color:var(--color-green); background:var(--color-green-bg);">
              <strong>Easy (2):</strong> Understand the concept.
            </div>
            <div class="callout" style="border-left-color:var(--color-warn-border); background:var(--color-warn-bg);">
              <strong>Medium (2):</strong> Apply the concept.
            </div>
            <div class="callout">
              <strong>Hard (2):</strong> Think independently and solve a slightly challenging problem.
            </div>
          </div>

          <div class="grid-2">
            <div class="stack-md">
              <h3 style="margin:0; color:var(--color-heading);">Week 1 — C++ Fundamentals (Levels 1–5)</h3>
              ${week1Levels
                .map(
                  (l) => `
                <button type="button" class="roadmap-level-btn" data-roadmap-level="${l.level}">
                  <div class="flex-between" style="width:100%;">
                    <strong>Level ${l.level}: ${escapeHtml(l.title)}</strong>
                    <span class="muted" style="font-size:0.78rem;">Open &rarr;</span>
                  </div>
                </button>
              `
                )
                .join('')}
            </div>
            <div class="stack-md">
              <h3 style="margin:0; color:var(--color-heading);">Week 2 — Basic Programming &amp; Logical Thinking (Levels 6–10)</h3>
              ${week2Levels
                .map(
                  (l) => `
                <button type="button" class="roadmap-level-btn" data-roadmap-level="${l.level}">
                  <div class="flex-between" style="width:100%;">
                    <strong>Level ${l.level}: ${escapeHtml(l.title)}</strong>
                    <span class="muted" style="font-size:0.78rem;">Open &rarr;</span>
                  </div>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </section>

        <div class="grid-2">
          <section class="card stack-md" aria-labelledby="exercises-heading">
            <h2 id="exercises-heading" class="section-title">8 Core Practical Exercises</h2>
            <p class="muted" style="margin:0;">Every core exercise maps directly to a coding challenge inside its level:</p>
            <div class="stack-md" style="gap:10px;">
              <div>
                <strong>Level 1 — C++ Basics</strong>
                <ul style="margin:4px 0 0; padding-left:20px;">
                  <li>#1 Print Hello World.</li>
                </ul>
              </div>
              <div>
                <strong>Level 3 — Arithmetic Operations</strong>
                <ul style="margin:4px 0 0; padding-left:20px;">
                  <li>#2 Addition of two numbers.</li>
                  <li>#3 Subtraction of two numbers.</li>
                  <li>#4 Multiplication of two numbers.</li>
                  <li>#5 Division of two numbers.</li>
                </ul>
              </div>
              <div>
                <strong>Level 5 — For Loops</strong>
                <ul style="margin:4px 0 0; padding-left:20px;">
                  <li>#6 Print numbers from 1 to 10.</li>
                  <li>#7 Print multiplication tables.</li>
                </ul>
              </div>
              <div>
                <strong>Level 8 — Star Patterns</strong>
                <ul style="margin:4px 0 0; padding-left:20px;">
                  <li>#8 Print basic star patterns.</li>
                </ul>
              </div>
            </div>
          </section>

          <section class="card stack-md" aria-labelledby="outcomes-overview-heading">
            <h2 id="outcomes-overview-heading" class="section-title">Logical Thinking &amp; Outcomes</h2>
            <div>
              <strong style="font-size:0.9rem;">Logical Thinking Module (Every Level):</strong>
              <ul style="margin:6px 0 14px; padding-left:20px; font-size:0.9rem;">
                ${course.logicalThinkingModuleSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
              </ul>
              <strong style="font-size:0.9rem;">Expected Learning Outcomes:</strong>
              <ul style="margin:6px 0 0; padding-left:20px; font-size:0.9rem;">
                ${course.learningOutcomes.map((lo) => `<li>${escapeHtml(lo.text)}</li>`).join('')}
              </ul>
            </div>
          </section>
        </div>

        <section class="card stack-md" aria-labelledby="home-support-heading">
          <div class="flex-between">
            <div>
              <h2 id="home-support-heading" class="section-title">Need Help? Student Support</h2>
              <p class="muted" style="margin:0;">Questions about registration, level unlocks, or interview details? Reach out directly:</p>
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

  function renderAuthPage(mode = 'login', errorMsg = '', pendingVerifyEmail = '', cohorts = []) {
    const isRegister = mode === 'register';
    const isVerify = mode === 'verify';
    const cohortList = Array.isArray(cohorts) ? cohorts : [];
    return `
      <div class="login-layout">
        <section class="login-brand-panel stack-md" aria-label="Course portal overview">
          <div class="brand-lockup-panel" style="align-self:flex-start;">
            <img
              src="/assets/logo-lockup.png"
              alt="Tensor School of CS and AI logo"
              class="brand-lockup-img"
            >
          </div>
          <div>
            <h1 style="margin:0 0 8px; font-size:1.5rem;">${isRegister ? 'Student Registration' : 'Portal Sign In'}</h1>
            <p style="margin:0; color:#E2E8F0; font-size:0.95rem;">
              Access all 10 C++ Quest levels, solve graded challenges, earn XP &amp; stars, and track your learning outcomes.
            </p>
          </div>
          <ul style="margin:0; padding-left:20px; color:#CBD5E1; font-size:0.9rem; display:flex; flex-direction:column; gap:6px;">
            <li>60 progressive beginner C++ challenges across 10 levels</li>
            <li>Instant feedback, hints, and explanation walkthroughs</li>
            <li>Personal interview readiness and faculty feedback</li>
          </ul>
          <div style="background:rgba(255,255,255,0.08); padding:14px; border-radius:var(--radius-sm); font-size:0.86rem;">
            <strong style="display:block; margin-bottom:6px; color:#67E8F9;">Teacher Login &amp; Student Support</strong>
            <p style="margin:0 0 6px; color:#E2E8F0;">
              Teacher dashboard access is restricted to <strong>bandaleaditya04567@gmail.com</strong> and approved faculty accounts registered by the primary teacher.
            </p>
            <p style="margin:0; color:#CBD5E1;">
              Student helpdesk: <a href="mailto:bandaleaditya04567@gmail.com" style="color:#67E8F9;">bandaleaditya04567@gmail.com</a> · <a href="tel:7569939909" style="color:#67E8F9;">7569939909</a>
            </p>
          </div>
        </section>

        <section class="card stack-md" aria-labelledby="auth-form-heading">
          <div class="auth-tabs" role="tablist" aria-label="Account access mode">
            <a href="#/login" class="tab-btn" role="tab" aria-selected="${!isRegister && !isVerify ? 'true' : 'false'}">Sign In</a>
            <a href="#/register" class="tab-btn" role="tab" aria-selected="${isRegister ? 'true' : 'false'}">Create Student Account</a>
            ${isVerify ? '<span class="tab-btn" role="tab" aria-selected="true">Verify Email OTP</span>' : ''}
          </div>

          <div>
            <h2 id="auth-form-heading" class="section-title">
              ${isVerify ? 'Verify Your Email Address' : isRegister ? 'Create Your Student Account' : 'Sign In with Email & Password'}
            </h2>
          </div>

          ${errorMsg ? `<div class="callout callout-error" role="alert">${escapeHtml(errorMsg)}</div>` : ''}

          ${
            isVerify
              ? `
            <form id="verify-otp-form" class="stack-md" novalidate>
              <div class="callout">
                Enter the <strong>6-digit verification code</strong> sent to <strong>${escapeHtml(pendingVerifyEmail || 'your email')}</strong>.
              </div>
              <div class="form-group">
                <label for="otp-email">Email Address</label>
                <input id="otp-email" name="email" type="email" required value="${escapeHtml(pendingVerifyEmail)}">
              </div>
              <div class="form-group">
                <label for="otp-code">6-Digit Verification Code</label>
                <input id="otp-code" name="code" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="123456">
              </div>
              <div class="flex-wrap">
                <button type="submit" class="btn btn-primary">Verify &amp; Sign In</button>
                <button type="button" id="resend-otp-btn" class="btn btn-secondary">Resend Code</button>
                <a href="#/login" class="btn btn-secondary">Back to Sign In</a>
              </div>
            </form>
          `
              : isRegister
              ? `
            <form id="register-form" class="stack-md" novalidate>
              <div class="form-group">
                <label for="register-name">Full Name</label>
                <input id="register-name" name="name" type="text" autocomplete="name" required placeholder="Enter your full name">
              </div>
              <div class="form-group">
                <label for="register-email">Email Address</label>
                <input id="register-email" name="email" type="email" autocomplete="email" required placeholder="you@university.edu">
              </div>
              <div class="form-group">
                <label for="register-password">Password (minimum 8 characters)</label>
                <input id="register-password" name="password" type="password" autocomplete="new-password" required minlength="8" placeholder="Create a strong password">
              </div>
              ${
                cohortList.length > 0
                  ? `<div class="form-group">
                       <label for="register-cohort">Cohort / Batch</label>
                       <select id="register-cohort" name="cohortId">
                         ${cohortList
                           .map(
                             (c) =>
                               `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}${c.code ? ` (${escapeHtml(c.code)})` : ''}</option>`
                           )
                           .join('')}
                       </select>
                     </div>`
                  : ''
              }
              <div class="flex-wrap">
                <button type="submit" class="btn btn-primary">Create Account &amp; Start</button>
                <a href="#/" class="btn btn-secondary">Back to Overview</a>
              </div>
            </form>
          `
              : `
            <form id="login-form" class="stack-md" novalidate>
              <div class="form-group">
                <label for="login-email">Email Address</label>
                <input id="login-email" name="email" type="email" autocomplete="email" required placeholder="you@university.edu">
              </div>
              <div class="form-group">
                <label for="login-password">Password</label>
                <input id="login-password" name="password" type="password" autocomplete="current-password" required placeholder="Enter your password">
              </div>
              <div class="flex-wrap">
                <button type="submit" class="btn btn-navy">Sign In</button>
                <a href="#/register" class="btn btn-secondary">New Student? Register</a>
                <a href="#/" class="btn btn-secondary">Back to Overview</a>
              </div>
            </form>
          `
          }
        </section>
      </div>
    `;
  }

  function renderLogin(errorMsg = '') {
    return renderAuthPage('login', errorMsg);
  }

  window.PortalPublicView = { renderHome, renderLogin, renderAuthPage };
})();
