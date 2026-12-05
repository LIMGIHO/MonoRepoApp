export default function DashboardLoading() {
  return (
    <main className="mb-main mb-dashboard-loading">
      <h1>대시보드</h1>
      <div className="mb-dashboard-loading-status" role="status">
        <span className="mb-loading-indicator" aria-hidden="true" />
        대시보드를 불러오는 중…
      </div>
      <div className="mb-dashboard-loading-preview" aria-hidden="true" />
    </main>
  );
}
