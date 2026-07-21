export default function MeetingSelector({ meetings, selectedId, onSelect }) {
  return (
    <select
      className="meeting-selector"
      value={selectedId ?? ""}
      onChange={(event) => onSelect(event.target.value)}
    >
      <option value="" disabled>
        Select a meeting…
      </option>
      {meetings.map((meeting) => (
        <option key={meeting.id} value={meeting.id}>
          {meeting.meet_code} — {new Date(meeting.started_at).toLocaleString()}{" "}
          {meeting.ended_at ? "(ended)" : "(live)"}
        </option>
      ))}
    </select>
  );
}
