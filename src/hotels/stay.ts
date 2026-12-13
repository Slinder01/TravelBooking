import { BadRequestException } from '@nestjs/common';

export function stayDates(checkIn: string, checkOut: string) {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (![start, end].every((date, i) =>
    Number.isFinite(date.getTime()) && date.getTime() % 86400000 === 0 &&
    date.toISOString().slice(0, 10) === [checkIn, checkOut][i].slice(0, 10)
  ) || start < today || end <= start) {
    throw new BadRequestException('Choose a check-in date from today onward and a later check-out date.');
  }
  return { start, end, nights: (end.getTime() - start.getTime()) / 86400000 };
}

export function overlappingStays(start: Date, end: Date) {
  return {
    checkInDate: { $lt: end }, checkOutDate: { $gt: start },
    $or: [
      { status: { $in: ['CONFIRMED', 'confirmed'] } },
      { status: { $in: ['PENDING_PAYMENT', 'PAYMENT_FAILED'] }, holdExpiresAt: { $gt: new Date() } },
    ],
  };
}
