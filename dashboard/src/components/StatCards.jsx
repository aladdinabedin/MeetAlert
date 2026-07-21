export default function StatCards({ participants, events }) {
  const attentive = participants.filter((p) => p.attention_status === "attentive").length;
  const drowsy = participants.filter((p) => p.attention_status === "drowsy").length;
  const escalated = events.filter((e) => e.escalated).length;

  return (
    <div className="stat-cards">
      <div className="stat-card">
        <span className="stat-value">{participants.length}</span>
        <span className="stat-label">Participants</span>
      </div>
      <div className="stat-card stat-good">
        <span className="stat-value">{attentive}</span>
        <span className="stat-label">Attentive</span>
      </div>
      <div className="stat-card stat-critical">
        <span className="stat-value">{drowsy}</span>
        <span className="stat-label">Currently drowsy</span>
      </div>
      <div className="stat-card">
        <span className="stat-value">{events.length}</span>
        <span className="stat-label">Events logged</span>
      </div>
      <div className="stat-card stat-warning">
        <span className="stat-value">{escalated}</span>
        <span className="stat-label">Escalated alerts</span>
      </div>
    </div>
  );
}
