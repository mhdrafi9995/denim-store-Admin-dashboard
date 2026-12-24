'use client';

import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { Plugin } from 'chart.js';

interface SparklineProps {
  data: number[];
  lineColor: string;
  fillTop: string;
  fillBottom: string;
}

export function KpiSparkline({ data, lineColor, fillTop, fillBottom }: SparklineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gradient = ctx.createLinearGradient(0, 0, 0, 44);
    gradient.addColorStop(0, fillTop);
    gradient.addColorStop(1, fillBottom);

    const chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: data.map((_, i) => i),
        datasets: [
          {
            data,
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
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { display: false },
          y: {
            display: false,
            min: Math.min(...data) * 0.65,
            max: Math.max(...data) * 1.15,
          },
        },
        layout: { padding: { left: 0, right: 0, top: 4, bottom: 0 } },
      },
    });

    return () => chart.destroy();
  }, [data, lineColor, fillTop, fillBottom]);

  return (
    <div className="sparkline-wrap">
      <canvas ref={canvasRef} />
    </div>
  );
}

const SALES_SERIES = {
  '6m': {
    labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [300, 680, 790, 960, 1080, 1420],
    highlightLabel: '1,420 Sales',
  },
  '12m': {
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [420, 510, 480, 620, 710, 690, 780, 910, 1020, 1140, 1260, 1420],
    highlightLabel: '1,420 Sales',
  },
} as const;

export function SalesOverviewChart({ range }: { range: '6m' | '12m' }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dataset = SALES_SERIES[range];
    const gradient = ctx.createLinearGradient(0, 0, 0, 210);
    gradient.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
    gradient.addColorStop(0.7, 'rgba(37, 99, 235, 0.08)');
    gradient.addColorStop(1, 'rgba(37, 99, 235, 0.0)');

    const calloutPlugin: Plugin<'line'> = {
      id: 'calloutBadge',
      afterDatasetsDraw(chart) {
        const meta = chart.getDatasetMeta(0);
        const point = meta.data[dataset.values.length - 1];
        if (!point) return;

        const { ctx: c } = chart;
        c.save();
        c.font = '600 11px Inter, system-ui, sans-serif';
        const tw = c.measureText(dataset.highlightLabel).width;
        const boxW = tw + 18;
        const boxH = 24;
        const x = Math.min(Math.max(point.x - boxW / 2, chart.chartArea.left), chart.chartArea.right - boxW + 8);
        const y = point.y - boxH - 12;

        c.fillStyle = '#0F223D';
        c.beginPath();
        c.roundRect(x, y, boxW, boxH, 6);
        c.fill();

        c.beginPath();
        c.moveTo(point.x - 4, y + boxH - 0.5);
        c.lineTo(point.x + 4, y + boxH - 0.5);
        c.lineTo(point.x, y + boxH + 4.5);
        c.closePath();
        c.fill();

        c.fillStyle = '#FFFFFF';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(dataset.highlightLabel, x + boxW / 2, y + boxH / 2 + 0.5);
        c.restore();
      },
    };

    const chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [...dataset.labels],
        datasets: [
          {
            label: 'Sales',
            data: [...dataset.values],
            borderColor: '#2563EB',
            borderWidth: 2.5,
            backgroundColor: gradient,
            fill: true,
            tension: 0.42,
            pointRadius: range === '6m' ? 4.5 : 3.5,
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
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F223D',
            padding: 9,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              label: (item) => `${Number(item.parsed.y).toLocaleString()} Sales`,
            },
          },
        },
        layout: { padding: { top: 26, right: 10, left: 0, bottom: 0 } },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: '#64748B', font: { size: 11, weight: 500 }, padding: 4 },
          },
          y: {
            min: 0,
            max: 1550,
            border: { display: false },
            grid: { color: '#E8EEF5', lineWidth: 1 },
            afterBuildTicks: (axis) => {
              axis.ticks = [{ value: 0 }, { value: 500 }, { value: 1000 }, { value: 1500 }];
            },
            ticks: {
              autoSkip: false,
              color: '#64748B',
              font: { size: 11, weight: 500 },
              padding: 8,
              callback: (v) => (v === 0 ? '0' : v === 500 ? '500' : v === 1000 ? '1K' : v === 1500 ? '1.5K' : ''),
            },
          },
        },
      },
      plugins: [calloutPlugin],
    });

    return () => chart.destroy();
  }, [range]);

  return (
    <div className="sales-chart-wrap">
      <canvas ref={canvasRef} />
    </div>
  );
}

export interface ColorBreakdownItem {
  name: string;
  percentage: number;
  color: string;
}

export function StockByColorChart({ items }: { items: ColorBreakdownItem[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chartData = items.length ? items : [{ name: 'No Stock', percentage: 100, color: '#E2E8F0' }];

    const chart = new Chart(ctx, {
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

    return () => chart.destroy();
  }, [items]);

  return (
    <div className="stock-color-body">
      <div className="donut-wrap">
        <canvas ref={canvasRef} />
        <div className="donut-center">
          <span className="donut-center-num">{items.length}</span>
          <span className="donut-center-sub">Colors</span>
        </div>
      </div>
      <ul className="color-legend-list">
        {items.length ? (
          items.map((item) => (
            <li key={item.name} className="color-legend-item">
              <span className="color-legend-left">
                <span className="color-legend-dot" style={{ backgroundColor: item.color }} />
                {item.name}
              </span>
              <span className="color-legend-pct">{item.percentage}%</span>
            </li>
          ))
        ) : (
          <li className="color-legend-item">
            <span className="color-legend-left">No color stock yet</span>
            <span className="color-legend-pct">0%</span>
          </li>
        )}
      </ul>
    </div>
  );
}
