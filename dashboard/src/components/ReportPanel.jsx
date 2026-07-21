import { useState } from "react";
import { supabase } from "../supabaseClient";
import { computeReportRows, saveReport, exportReportCSV, exportReportPDF } from "../lib/report";

export default function ReportPanel({ meeting, participants, events }) {
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState(null); // null | "generating" | "ready" | "error"

  async function handleGenerate() {
    setStatus("generating");
    const computed = computeReportRows(participants, events);
    try {
      await saveReport(supabase, meeting.id, computed);
      setRows(computed);
      setStatus("ready");
    } catch (error) {
      console.error("Failed to save report:", error);
      setStatus("error");
    }
  }

  async function handleEndMeeting() {
    const { error } = await supabase
      .from("meetings")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", meeting.id);
    if (error) console.error("Failed to end meeting:", error);
  }

  return (
    <section className="dashboard-panel">
      <div className="report-header">
        <h2>Session report</h2>
        <div className="report-actions">
          {!meeting.ended_at && (
            <button type="button" onClick={handleEndMeeting}>
              End meeting
            </button>
          )}
          <button type="button" onClick={handleGenerate} disabled={status === "generating"}>
            {status === "generating" ? "Generating…" : "Generate report"}
          </button>
          {rows && (
            <>
              <button type="button" onClick={() => exportReportCSV(meeting, rows)}>
                Export CSV
              </button>
              <button type="button" onClick={() => exportReportPDF(meeting, rows)}>
                Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {status === "error" && (
        <p className="empty-state">Could not save the report — check the browser console for details.</p>
      )}

      {rows ? (
        rows.length === 0 ? (
          <p className="empty-state">No participants to report on yet.</p>
        ) : (
          <table className="participant-table">
            <thead>
              <tr>
                <th>Participant</th>
                <th>Events</th>
                <th>Alarms</th>
                <th>Avg score</th>
                <th>Attentiveness</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.participantId}>
                  <td>{row.displayName}</td>
                  <td className="numeric">{row.totalEvents}</td>
                  <td className="numeric">{row.totalAlarms}</td>
                  <td className="numeric">{row.averageScore}</td>
                  <td className="numeric">{row.attentivenessPercentage}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : (
        <p className="empty-state">Click "Generate report" to summarize this meeting.</p>
      )}
    </section>
  );
}
