/* ==========================================================================
   Denim Store Kochi Admin — Chart Data (used by js/charts.js)
   Product rows are fetched live from Supabase public."Table".
   ========================================================================== */

window.DENIM_DATA = {
  // Sales Overview datasets
  salesOverview: {
    '6m': {
      labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      values: [300, 680, 790, 960, 1080, 1420],
      highlightIndex: 5,
      highlightLabel: '1,420 Sales',
    },
    '12m': {
      labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      values: [420, 510, 480, 620, 710, 690, 780, 910, 1020, 1140, 1260, 1420],
      highlightIndex: 11,
      highlightLabel: '1,420 Sales',
    },
  },

  // Initial Stock by Color chart placeholder before live Supabase load
  stockByColor: [
    { name: 'Blue', percentage: 32, color: '#2563EB' },
    { name: 'Dark Blue', percentage: 28, color: '#1B3A66' },
    { name: 'Grey', percentage: 20, color: '#94A3B8' },
    { name: 'Beige', percentage: 12, color: '#D3BE9B' },
    { name: 'Black', percentage: 8, color: '#0F172A' },
  ],
};
