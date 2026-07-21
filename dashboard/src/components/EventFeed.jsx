const EVENT_LABEL = {
  prolonged_closure: "Prolonged eye closure",
  frequent_blinking: "Frequent blinking",
  yawning: "Yawning",
  head_nodding: "Head nodding",
  combined_alarm: "Multiple signs of drowsiness",
};

export default function EventFeed({ events, participants }) {
  const nameById = Object.fromEntries(participants.map((p) => [p.id, p.display_name]));
  const sorted = [...events].sort((a, b) => new Date(b.detected_at) - new Date(a.detected_at));

  if (sorted.length === 0) {
    return <p className="empty-state">No drowsiness events yet.</p>;
  }

  return (
    <ul className="event-feed">
      {sorted.map((event) => (
        <li key={event.id} className={event.escalated ? "event-item event-escalated" : "event-item"}>
          <span className="event-participant">{nameById[event.participant_id] ?? "Unknown"}</span>
          <span className="event-type">{EVENT_LABEL[event.event_type] ?? event.event_type}</span>
          <span className="event-score numeric">score {Math.round(event.score)}</span>
          <span className="event-time numeric">{new Date(event.detected_at).toLocaleTimeString()}</span>
        </li>
      ))}
    </ul>
  );
}
