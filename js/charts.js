/* ==========================================================================
   Cross Country Denim Store Admin — Chart.js Setup
   ========================================================================== */

window.DenimCharts = (() => {
  let salesChart = null;
  let donutChart = null;

  /* ---------- KPI Sparkline Builder ---------- */
  function createSparkline(canvasId, dataPoints, lineColor, fillTop, fillBottom) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, 44);
    gradient.addColorStop(0, fillTop);
    gradient.addColorStop(1, fillBottom);

    return new Chart(ctx, {
      type: 'line',
      data: {
        labels: dataPoints.map((_, i) => i),
        datasets: [
          {
            data: dataPoints,
            borderColor: lineColor,
            borderWidth: 2.2,
            fill: true,
            backgroundColor: gradient,
            tension: 0.44,
            pointRadius: 0,
            pointHoverRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 600 },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        scales: {
          x: { display: false },
          y: {
            display: false,
            min: Math.min(...dataPoints) * 0.65,
            max: Math.max(...dataPoints) * 1.15,
          },
        },
        layout: {
          padding: { left: 0, right: 0, top: 4, bottom: 0 },
        },
      },
    });
  }

  /* ---------- Sales Overview Floating Callout Plugin ---------- */
  const calloutBadgePlugin = {
    id: 'calloutBadge',
    afterDatasetsDraw(chart, _args, pluginOptions) {
      const { ctx } = chart;
      const meta = chart.getDatasetMeta(0);
      const index = pluginOptions.highlightIndex ?? meta.data.length - 1;
      const point = meta.data[index];
      if (!point) return;

      const text = pluginOptions.highlightLabel || '';
      if (!text) return;

      ctx.save();
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const textWidth = ctx.measureText(text).width;
      const padX = 9;
      const boxW = textWidth + padX * 2;
      const boxH = 24;
      const x = Math.min(Math.max(point.x - boxW / 2, chart.chartArea.left), chart.chartArea.right - boxW + 8);
      const y = point.y - boxH - 12;

      // Dark navy rounded pill
      ctx.fillStyle = '#0F223D';
      ctx.shadowColor = 'rgba(15, 34, 61, 0.25)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 6);
      ctx.fill();

      // Pointer triangle
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.moveTo(point.x - 4, y + boxH - 0.5);
      ctx.lineTo(point.x + 4, y + boxH - 0.5);
      ctx.lineTo(point.x, y + boxH + 4.5);
      ctx.closePath();
      ctx.fill();

      // Text
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + boxW / 2, y + boxH / 2 + 0.5);
      ctx.restore();
    },
  };

  /* ---------- Sales Overview Area Line Chart ---------- */
  function renderSalesOverview(rangeKey = '6m') {
    const canvas = document.getElementById('salesOverviewChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dataset = window.DENIM_DATA.salesOverview[rangeKey] || window.DENIM_DATA.salesOverview['6m'];

    const gradient = ctx.createLinearGradient(0, 0, 0, 210);
    gradient.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
    gradient.addColorStop(0.7, 'rgba(37, 99, 235, 0.08)');
    gradient.addColorStop(1, 'rgba(37, 99, 235, 0.0)');

    if (salesChart) {
      salesChart.destroy();
    }

    salesChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: dataset.labels,
        datasets: [
          {
            label: 'Sales',
            data: dataset.values,
            borderColor: '#2563EB',
            borderWidth: 2.5,
            backgroundColor: gradient,
            fill: true,
            tension: 0.42,
            pointRadius: rangeKey === '6m' ? 4.5 : 3.5,
            pointHoverRadius: 6,
            pointBackgroundColor: '#2563EB',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F223D',
            titleFont: { family: 'Inter', size: 11, weight: '600' },
            bodyFont: { family: 'Inter', size: 12, weight: '600' },
            padding: 9,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              label: (item) => `${item.parsed.y.toLocaleString()} Sales`,
            },
          },
          calloutBadge: {
            highlightIndex: dataset.highlightIndex,
            highlightLabel: dataset.highlightLabel,
          },
        },
        layout: {
          padding: { top: 26, right: 10, left: 0, bottom: 0 },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: '#64748B',
              font: { family: 'Inter', size: 11, weight: '500' },
              padding: 4,
            },
          },
          y: {
            min: 0,
            max: 1550,
            border: { display: false },
            grid: {
              color: '#E8EEF5',
              lineWidth: 1,
            },
            afterBuildTicks: (axis) => {
              axis.ticks = [
                { value: 0 },
                { value: 500 },
                { value: 1000 },
                { value: 1500 },
              ];
            },
            ticks: {
              autoSkip: false,
              color: '#64748B',
              font: { family: 'Inter', size: 11, weight: '500' },
              padding: 8,
              callback: (v) => {
                if (v === 0) return '0';
                if (v === 500) return '500';
                if (v === 1000) return '1K';
                if (v === 1500) return '1.5K';
                return '';
              },
            },
          },
        },
      },
      plugins: [calloutBadgePlugin],
    });
  }

  /* ---------- Stock by Color Donut Chart ---------- */
  function renderStockByColor(customItems = null) {
    const canvas = document.getElementById('stockColorChart');
    const legendEl = document.getElementById('colorLegendList');
    const centerNum = document.querySelector('.donut-center-num');
    if (!canvas) return;

    const items = Array.isArray(customItems)
      ? customItems
      : window.DENIM_DATA.stockByColor;

    if (centerNum) {
      centerNum.textContent = String(items.length);
    }

    if (donutChart) {
      donutChart.destroy();
    }

    const chartData = items.length
      ? items
      : [{ name: 'No Stock', percentage: 100, color: '#E2E8F0' }];

    donutChart = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: chartData.map((i) => i.name),
        datasets: [
          {
            data: chartData.map((i) => i.percentage),
            backgroundColor: chartData.map((i) => i.color),
            borderColor: '#FFFFFF',
            borderWidth: 2.5,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        rotation: -60,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F223D',
            padding: 8,
            cornerRadius: 8,
            callbacks: {
              label: (item) => ` ${item.label}: ${item.parsed}%`,
            },
          },
        },
      },
    });

    if (legendEl) {
      legendEl.innerHTML = items.length
        ? items
            .map(
              (item) => `
              <li class="color-legend-item">
                <span class="color-legend-left">
                  <span class="color-legend-dot" style="background-color:${item.color};"></span>
                  ${item.name}
                </span>
                <span class="color-legend-pct">${item.percentage}%</span>
              </li>`
            )
            .join('')
        : '<li class="color-legend-item"><span class="color-legend-left">No color stock yet</span><span class="color-legend-pct">0%</span></li>';
    }
  }

  /* ---------- Initialize All Charts ---------- */
  function init() {
    createSparkline('sparkProducts', [22, 30, 26, 38, 42, 58, 52, 66], '#3B82F6', 'rgba(59, 130, 246, 0.42)', 'rgba(11, 24, 44, 0.0)');
    createSparkline('sparkStock', [18, 28, 34, 29, 44, 38, 50, 48], '#8B5CF6', 'rgba(139, 92, 246, 0.25)', 'rgba(139, 92, 246, 0.0)');
    createSparkline('sparkOrders', [20, 24, 35, 32, 48, 56, 52, 68], '#22C55E', 'rgba(34, 197, 94, 0.25)', 'rgba(34, 197, 94, 0.0)');
    createSparkline('sparkRating', [24, 28, 25, 32, 42, 38, 48, 52], '#F59E0B', 'rgba(245, 158, 11, 0.25)', 'rgba(245, 158, 11, 0.0)');

    renderSalesOverview('6m');
    renderStockByColor();
  }

  return {
    init,
    renderSalesOverview,
    renderStockByColor,
  };
})();
