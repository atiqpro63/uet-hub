export default function Loading() {
  return <section className="dashboard-page" aria-busy="true" aria-live="polite">
    <span className="eyebrow">UET HUB</span>
    <h1>Loading updates and resources…</h1>
    <div className="brief-card loading-placeholder"><span /><span /><span /></div>
  </section>;
}
