export const MAX_CANDIDATES_PER_SESSION = 6;

export type ScheduleState = 'AVAILABLE' | 'PLACES_AVAILABLE' | 'FULL' | 'CANCELLED' | 'COMPLETED';

export function getScheduleState(sessionStatus: string, occupied: number): { status: ScheduleState; occupied: number; remaining: number; capacity: number } {
  const safeCount = Math.max(0, occupied);
  const capacity = MAX_CANDIDATES_PER_SESSION;
  const status: ScheduleState = sessionStatus === 'CANCELLED' || sessionStatus === 'COMPLETED'
    ? sessionStatus
    : safeCount >= capacity ? 'FULL' : safeCount === 0 ? 'AVAILABLE' : 'PLACES_AVAILABLE';
  return { status, occupied: safeCount, remaining: Math.max(0, capacity - safeCount), capacity };
}
