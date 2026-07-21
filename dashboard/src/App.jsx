import { useState } from "react";
import { useMeetings } from "./hooks/useMeetings";
import { useRealtimeTable } from "./hooks/useRealtimeTable";
import MeetingSelector from "./components/MeetingSelector";
import StatCards from "./components/StatCards";
import ParticipantList from "./components/ParticipantList";
import EventFeed from "./components/EventFeed";
import ReportPanel from "./components/ReportPanel";
import "./App.css";

function App() {
  const { meetings, error: meetingsError } = useMeetings();
  const [selectedMeetingId, setSelectedMeetingId] = useState(null);

  const { rows: participants, error: participantsError } = useRealtimeTable(
    "participants",
    "meeting_id",
    selectedMeetingId,
    "joined_at"
  );
  const { rows: events, error: eventsError } = useRealtimeTable(
    "drowsiness_events",
    "meeting_id",
    selectedMeetingId,
    "detected_at"
  );

  const selectedMeeting = meetings.find((m) => m.id === selectedMeetingId) ?? null;
  const loadError = meetingsError || participantsError || eventsError;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>MeetAlert AI — Teacher Dashboard</h1>
        <MeetingSelector meetings={meetings} selectedId={selectedMeetingId} onSelect={setSelectedMeetingId} />
      </header>

      {loadError && (
        <p className="error-banner">
          Couldn't reach Supabase: {loadError}. Check dashboard/.env has the correct project URL and anon key.
        </p>
      )}

      {selectedMeeting ? (
        <>
          <StatCards participants={participants} events={events} />
          <div className="dashboard-columns">
            <section className="dashboard-panel">
              <h2>Participants</h2>
              <ParticipantList participants={participants} />
            </section>
            <section className="dashboard-panel">
              <h2>Live drowsiness events</h2>
              <EventFeed events={events} participants={participants} />
            </section>
          </div>
          <ReportPanel meeting={selectedMeeting} participants={participants} events={events} />
        </>
      ) : (
        <p className="empty-state">Select a meeting above to see live status.</p>
      )}
    </div>
  );
}

export default App;
