import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

function parseDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'schedules:manage');
    const date = parseDate(request.nextUrl.searchParams.get('date'));
    if (!date) return NextResponse.json({ error: 'Date invalide.' }, { status: 400 });
    const sessions = await db.employmentSession.findMany({
      where: { sessionDate: date, status: { not: 'CANCELLED' } },
      orderBy: { slot: 'asc' },
      include: {
        course: { select: { title: true } },
        trainer: { include: { user: { select: { firstName: true, lastName: true } } } },
        assignments: {
          where: { status: { in: ['CONFIRMED', 'ATTENDED', 'ABSENT'] } },
          orderBy: { candidate: { lastName: 'asc' } },
          include: { candidate: { select: { id: true, firstName: true, lastName: true, phone: true } }, attendance: { select: { present: true, note: true } } },
        },
      },
    });
    const items = sessions.flatMap(schedule => schedule.assignments.map(assignment => ({
      id: assignment.id,
      candidate: assignment.candidate,
      course: schedule.course.title,
      trainer: schedule.trainer.user ? `${schedule.trainer.user.firstName} ${schedule.trainer.user.lastName}` : 'Formatrice',
      title: schedule.title,
      slot: schedule.slot,
      status: assignment.status,
      attendance: assignment.attendance?.present === true || assignment.status === 'ATTENDED' ? 'PRESENT' : assignment.attendance?.present === false || assignment.status === 'ABSENT' ? 'ABSENT' : 'PENDING',
      note: assignment.attendance?.note || '',
    })));
    return NextResponse.json({ date: date.toISOString().slice(0, 10), sessions: sessions.length, items });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de charger les pointages de cette journée.' }, { status: 500 });
  }
}
