import { useEffect, useMemo, useRef, useState } from "react";

// The server's clock, so "Join the room" and the timer don't depend on a wrong computer clock.
// sync(serverNow) stores the difference; now() is the server's time. Re-renders every `everyMs`.
export function useClock(everyMs = 15000) {
  const offset = useRef(0);
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return useMemo(
    () => ({
      sync: (serverNow) => {
        if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
      },
      now: () => Date.now() + offset.current,
    }),
    [],
  );
}

// The room is open from 5 minutes before the start until the end, for an accepted interview.
export function roomOpen(interview, now) {
  return (
    interview.status === "accepted" &&
    now >= new Date(interview.opensAt).getTime() &&
    now < new Date(interview.endsAt).getTime()
  );
}
