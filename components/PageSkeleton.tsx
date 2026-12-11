// Shown instantly while a tab's data loads, so taps feel immediate.
export default function PageSkeleton({ title }: { title: string }) {
  return (
    <main className="page" aria-busy="true">
      <h1>{title}</h1>
      <div className="sk sk-line" style={{ width: '40%', marginTop: 8 }} />
      <div className="sk sk-card" style={{ marginTop: 22 }} />
      <div className="sk sk-card" style={{ height: 96 }} />
      <div className="sk sk-card" style={{ height: 150 }} />
    </main>
  )
}
