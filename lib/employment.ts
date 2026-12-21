export type OfferAvailability = 'OPEN' | 'FULL' | 'EXPIRED' | 'CLOSED';

export function getOfferAvailability(input: { active: boolean; deadline: Date | null; openings: number; hiredCount: number }, now = new Date()): { availability: OfferAvailability; availablePositions: number } {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const deadlineDay = input.deadline ? new Date(Date.UTC(input.deadline.getUTCFullYear(), input.deadline.getUTCMonth(), input.deadline.getUTCDate())) : null;
  const availablePositions = Math.max(0, input.openings - input.hiredCount);
  if (!input.active) return { availability: 'CLOSED', availablePositions };
  if (deadlineDay && deadlineDay < today) return { availability: 'EXPIRED', availablePositions };
  if (availablePositions === 0) return { availability: 'FULL', availablePositions };
  return { availability: 'OPEN', availablePositions };
}
