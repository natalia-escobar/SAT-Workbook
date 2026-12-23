const Bar = ({ w, h = 12, style }) => (
  <div className="skeleton-bar" style={{ width: w, maxWidth: "100%", height: h, ...style }} />
);

export default function StudentsSkeleton({ rows = 6 }) {
  return (
    <main className="page" aria-busy="true" aria-label="Loading">
      <Bar w={160} h={26} />
      <Bar w={90} style={{ margin: "14px 0 24px" }} />
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto auto",
            gap: 16,
            alignItems: "center",
            padding: "16px 20px",
            border: "0.5px solid #e0e0de",
            borderRadius: 10,
            marginTop: 8,
          }}
        >
          <div>
            <Bar w={130 + (i % 3) * 20} h={16} />
            <Bar w={210} style={{ marginTop: 8 }} />
          </div>
          <Bar w={48} h={26} style={{ borderRadius: 999 }} />
          <Bar w={60} />
        </div>
      ))}
    </main>
  );
}