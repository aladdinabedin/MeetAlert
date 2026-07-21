import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

/** All meetings, newest first, kept live as new ones are created or ended. */
export function useMeetings() {
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    supabase
      .from("meetings")
      .select("*")
      .order("started_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error("Failed to load meetings:", error);
          if (isMounted) setError(error.message);
          return;
        }
        if (isMounted) setMeetings(data);
      });

    const channel = supabase
      .channel("meetings-list")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "meetings" }, (payload) => {
        setMeetings((current) => [payload.new, ...current]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "meetings" }, (payload) => {
        setMeetings((current) => current.map((m) => (m.id === payload.new.id ? payload.new : m)));
      })
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  return { meetings, error };
}
