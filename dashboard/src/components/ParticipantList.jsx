const STATUS_LABEL = {
  attentive: "Attentive",
  drowsy: "Drowsy",
  away: "Away",
};

export default function ParticipantList({ participants }) {
  if (participants.length === 0) {
    return <p className="empty-state">No participants have joined yet.</p>;
  }

  return (
    <table className="participant-table">
      <thead>
        <tr>
          <th>Participant</th>
          <th>Status</th>
          <th>Joined</th>
        </tr>
      </thead>
      <tbody>
        {participants.map((participant) => (
          <tr key={participant.id}>
            <td>{participant.display_name}</td>
            <td>
              <span className={`status-badge status-${participant.attention_status}`}>
                <span className="status-dot" aria-hidden="true" />
                {STATUS_LABEL[participant.attention_status] ?? participant.attention_status}
              </span>
            </td>
            <td className="numeric">{new Date(participant.joined_at).toLocaleTimeString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
