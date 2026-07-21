import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * One row per participant, aggregated from their drowsiness_events.
 * attentivenessPercentage is a simple heuristic (not a true time-based
 * measure, since we only log discrete alarm events, not a continuous
 * attention timeline): each logged alarm costs 5 points off 100, floored at 0.
 */
export function computeReportRows(participants, events) {
  return participants.map((participant) => {
    const participantEvents = events.filter((e) => e.participant_id === participant.id);
    const totalEvents = participantEvents.length;
    const totalAlarms = participantEvents.filter((e) => e.escalated).length;
    const averageScore = totalEvents
      ? participantEvents.reduce((sum, e) => sum + Number(e.score), 0) / totalEvents
      : 0;

    return {
      participantId: participant.id,
      displayName: participant.display_name,
      totalEvents,
      totalAlarms,
      averageScore: Math.round(averageScore * 10) / 10,
      attentivenessPercentage: Math.max(0, 100 - totalEvents * 5),
    };
  });
}

/** Replaces any previously generated report for this meeting with fresh rows. */
export async function saveReport(supabase, meetingId, rows) {
  const { error: deleteError } = await supabase.from("reports").delete().eq("meeting_id", meetingId);
  if (deleteError) throw deleteError;

  if (rows.length === 0) return;

  const { error: insertError } = await supabase.from("reports").insert(
    rows.map((row) => ({
      meeting_id: meetingId,
      participant_id: row.participantId,
      total_events: row.totalEvents,
      total_alarms: row.totalAlarms,
      average_score: row.averageScore,
      attentiveness_percentage: row.attentivenessPercentage,
    }))
  );
  if (insertError) throw insertError;
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value) {
  const str = String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function exportReportCSV(meeting, rows) {
  const header = ["Participant", "Total Events", "Total Alarms", "Average Score", "Attentiveness %"];
  const lines = rows.map((r) => [r.displayName, r.totalEvents, r.totalAlarms, r.averageScore, r.attentivenessPercentage]);
  const csv = [header, ...lines].map((row) => row.map(csvEscape).join(",")).join("\n");
  downloadBlob(csv, `meetalert-report-${meeting.meet_code}.csv`, "text/csv");
}

export function exportReportPDF(meeting, rows) {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text("MeetAlert AI - Session Report", 14, 18);
  doc.setFontSize(10);
  doc.text(`Meeting: ${meeting.meet_code}`, 14, 26);
  doc.text(`Date: ${new Date(meeting.started_at).toLocaleString()}`, 14, 32);

  autoTable(doc, {
    startY: 40,
    head: [["Participant", "Total Events", "Total Alarms", "Avg Score", "Attentiveness %"]],
    body: rows.map((r) => [r.displayName, r.totalEvents, r.totalAlarms, r.averageScore, `${r.attentivenessPercentage}%`]),
  });

  doc.save(`meetalert-report-${meeting.meet_code}.pdf`);
}
