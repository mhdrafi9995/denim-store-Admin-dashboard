export default function DashboardLoading() {
  return (
    <div className="app-shell" aria-busy="true" aria-label="Loading dashboard">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img
            src="/assets/images/logo-denim-store-white.png"
            alt="Denim Store Kochi"
            className="sidebar-logo-img"
          />
        </div>
        <div className="sidebar-nav" style={{ gap: 10 }}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={i}
              className="shimmer-box shimmer-box-dark"
              style={{ height: 34, width: '100%', borderRadius: 10 }}
            />
          ))}
        </div>
      </aside>

      <main className="main-content">
        <header className="top-header">
          <span className="shimmer-box" style={{ height: 38, width: 340, borderRadius: 12 }} />
          <span className="shimmer-box shimmer-pill" style={{ height: 38, width: 120 }} />
        </header>

        <div className="dashboard-body">
          <div className="page-header">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="shimmer-box" style={{ height: 26, width: 140 }} />
              <span className="shimmer-box" style={{ height: 14, width: 280 }} />
            </div>
          </div>

          <section className="kpi-grid">
            <div className="kpi-card kpi-card-dark">
              <div className="kpi-top">
                <span className="shimmer-box shimmer-box-dark" style={{ width: 36, height: 36, borderRadius: 10 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span className="shimmer-box shimmer-box-dark" style={{ width: 78, height: 10 }} />
                  <span className="shimmer-box shimmer-box-dark kpi-shimmer-val" />
                </div>
              </div>
              <div className="sparkline-wrap" />
            </div>
            {[1, 2, 3].map((i) => (
              <div key={i} className="kpi-card">
                <div className="kpi-top">
                  <span className="shimmer-box" style={{ width: 36, height: 36, borderRadius: 10 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span className="shimmer-box" style={{ width: 72, height: 10 }} />
                    <span className="shimmer-box kpi-shimmer-val" />
                  </div>
                </div>
                <div className="sparkline-wrap" />
              </div>
            ))}
          </section>

          <section className="analytics-grid">
            <div className="card analytics-sales" style={{ minHeight: 230 }}>
              <span className="shimmer-box" style={{ width: 120, height: 14, marginBottom: 14 }} />
              <span className="shimmer-box" style={{ flex: 1, width: '100%', borderRadius: 12 }} />
            </div>
            <div className="card">
              <span className="shimmer-box" style={{ width: 100, height: 14, marginBottom: 12 }} />
              {[1, 2, 3].map((i) => (
                <div key={i} className="top-shimmer-row">
                  <span className="shimmer-box" style={{ width: 40, height: 40, borderRadius: 8 }} />
                  <div className="top-shimmer-lines">
                    <span className="shimmer-box" style={{ width: '80%', height: 11 }} />
                    <span className="shimmer-box" style={{ width: '55%', height: 10 }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="card">
              <span className="shimmer-box" style={{ width: 110, height: 14, marginBottom: 12 }} />
              <div className="stock-color-body">
                <div className="shimmer-box donut-shimmer-ring" />
                <div className="color-legend-list">
                  {[70, 82, 60, 64, 52].map((w, idx) => (
                    <span key={idx} className="shimmer-box" style={{ width: w, height: 10 }} />
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="table-card" style={{ padding: 16 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} style={{ display: 'flex', gap: 14, padding: '10px 0', borderBottom: i < 5 ? '1px solid #f1f5f9' : 'none' }}>
                <span className="shimmer-box" style={{ width: 34, height: 34, borderRadius: 8 }} />
                <span className="shimmer-box" style={{ flex: 1, height: 14, alignSelf: 'center' }} />
                <span className="shimmer-box" style={{ width: 80, height: 14, alignSelf: 'center' }} />
                <span className="shimmer-box shimmer-pill" style={{ width: 58, height: 20, alignSelf: 'center' }} />
              </div>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
}
