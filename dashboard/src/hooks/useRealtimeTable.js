import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

/**
 * Loads rows from `table` where `filterColumn = filterValue`, ordered by
 * `orderColumn`, then keeps them in sync with Postgres changes over
 * Supabase Realtime for as long as the component stays mounted.
 */
export function useRealtimeTable(table, filterColumn, filterValue, orderColumn) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!filterValue) {
      setRows([]);
      return;
    }

    let isMounted = true;

    supabase
      .from(table)
      .select("*")
      .eq(filterColumn, filterValue)
      .order(orderColumn, { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          console.error(`Failed to load ${table}:`, error);
          if (isMounted) setError(error.message);
          return;
        }
        if (isMounted) setRows(data);
      });

    const channel = supabase
      .channel(`${table}-${filterValue}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `${filterColumn}=eq.${filterValue}` },
        (payload) => {
          setRows((current) => {
            if (payload.eventType === "INSERT") return [...current, payload.new];
            if (payload.eventType === "UPDATE")
              return current.map((row) => (row.id === payload.new.id ? payload.new : row));
            if (payload.eventType === "DELETE")
              return current.filter((row) => row.id !== payload.old.id);
            return current;
          });
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [table, filterColumn, filterValue, orderColumn]);

  return { rows, error };
}
