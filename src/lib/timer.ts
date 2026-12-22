// Running timer. Only its start time is kept, so background tabs, reloads and page changes cost no time.
export interface RunningTimer {
  startedAt: number; // epoch ms
  clientId: string;
  description: string;
  /** As typed; null = use the rate suggested for the client. */
  hourlyRate: string | null;
  /** The work the time is booked on. A task also counts for its deadline. */
  taskId?: string | null;
  deadlineId?: string | null;
}

export const timerKey = (userId: string) => `nexusflow_timer:${userId}`;

export function loadTimer(userId: string): RunningTimer | null {
  try {
    const timer = JSON.parse(localStorage.getItem(timerKey(userId)) ?? "null");
    return typeof timer?.startedAt === "number" ? timer : null;
  } catch {
    return null;
  }
}

export function saveTimer(userId: string, timer: RunningTimer | null) {
  try {
    if (timer) localStorage.setItem(timerKey(userId), JSON.stringify(timer));
    else localStorage.removeItem(timerKey(userId));
  } catch { /* storage unavailable: the timer still runs while the page is open */ }
}

export const elapsedSeconds = (startedAt: number, now = Date.now()) => Math.max(0, Math.floor((now - startedAt) / 1000));
