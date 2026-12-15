(function () {
  function renderProblemsPerLevelChart(problemsPerLevel) {
    const width = 620;
    const height = 228;
    const padLeft = 34;
    const padRight = 14;
    const padTop = 32;
    const padBottom = 38;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxTotal = 6;
    const stepW = chartW / problemsPerLevel.length;
    const barW = Math.min(34, stepW * 0.56);

    const gridLines = [];
    for (let v = 0; v <= maxTotal; v += 1) {
      const y = padTop + chartH - (v / maxTotal) * chartH;
      gridLines.push(`
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}"
              stroke="var(--color-border-light)" stroke-width="1" />
        <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end"
              font-size="11" fill="var(--color-text-muted)">${v}</text>
      `);
    }

    const bars = problemsPerLevel
      .map((item, idx) => {
        const cx = padLeft + idx * stepW + stepW / 2;
        const x = cx - barW / 2;
        const totalH = chartH;
        const totalY = padTop;
        const doneH = (item.completed / maxTotal) * chartH;
        const doneY = padTop + chartH - doneH;
        const fill = item.completed === item.total ? '#01C686' : '#06B6D4';
        const starLabel = item.stars ? '★'.repeat(item.stars) : '';

        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${totalY.toFixed(1)}" width="${barW.toFixed(1)}" height="${totalH.toFixed(1)}"
                  rx="5" fill="var(--color-border-light)" />
            ${
              item.completed > 0
                ? `<rect x="${x.toFixed(1)}" y="${doneY.toFixed(1)}" width="${barW.toFixed(1)}" height="${doneH.toFixed(1)}"
                         rx="5" fill="${fill}" />`
                : ''
            }
            ${
              starLabel
                ? `<text x="${cx.toFixed(1)}" y="${(totalY - 17).toFixed(1)}" text-anchor="middle"
                         font-size="10" fill="#F59E0B">${starLabel}</text>`
                : ''
            }
            <text x="${cx.toFixed(1)}" y="${(totalY - 5).toFixed(1)}" text-anchor="middle"
                  font-size="10.5" font-weight="700" fill="var(--color-heading)">${item.completed}/${item.total}</text>
            <text x="${cx.toFixed(1)}" y="${height - 14}" text-anchor="middle"
                  font-size="11.5" font-weight="700" fill="var(--color-heading)">L${item.level}</text>
          </g>
        `;
      })
      .join('');

    return `
      <div style="width:100%; overflow:hidden;">
        <svg viewBox="0 0 ${width} ${height}" width="100%" role="img"
             aria-label="Bar chart showing problems solved per level from Level 1 to Level 10">
          <title>Problems Solved Per Level (Levels 1 to 10)</title>
          ${gridLines.join('')}
          <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}"
                stroke="var(--color-border)" stroke-width="1.5" />
          ${bars}
        </svg>
        <div class="flex-wrap muted" style="font-size:0.8rem; margin-top:4px;">
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#01C686;"></span> Level complete (5/5)</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#06B6D4;"></span> In progress</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--color-border-light);"></span> Total (6 per level)</span>
        </div>
      </div>
    `;
  }

  window.PortalCharts = { renderProblemsPerLevelChart };
})();
