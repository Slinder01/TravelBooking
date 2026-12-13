import { BadRequestException } from '@nestjs/common';

export enum PassengerType {
  ADULT = 'adult',
  CHILD = 'child',
  INFANT = 'infant',
}

export interface PassengerCounts {
  adults: number;
  children: number;
  infants: number;
  seatedCount: number;
  totalTravelers: number;
}

export interface PassengerCountInput {
  passengers?: number;
  passengerCount?: number;
  adults?: number;
  children?: number;
  infants?: number;
}

export function resolvePassengerCounts(input: PassengerCountInput): PassengerCounts {
  const hasTypedCounts =
    input.adults !== undefined ||
    input.children !== undefined ||
    input.infants !== undefined;

  const explicitSeated = input.passengerCount ?? input.passengers;

  if (!hasTypedCounts) {
    const adults = explicitSeated ?? 1;
    if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
      throw new BadRequestException(
        'passengerCount must be an integer between 1 and 9',
      );
    }
    return {
      adults,
      children: 0,
      infants: 0,
      seatedCount: adults,
      totalTravelers: adults,
    };
  }

  const adults = input.adults ?? 1;
  const children = input.children ?? 0;
  const infants = input.infants ?? 0;

  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    throw new BadRequestException('At least 1 adult passenger is required (1 to 9)');
  }
  if (!Number.isInteger(children) || children < 0 || children > 8) {
    throw new BadRequestException('children must be a non-negative integer');
  }
  if (!Number.isInteger(infants) || infants < 0 || infants > 9) {
    throw new BadRequestException('infants must be a non-negative integer');
  }
  if (infants > adults) {
    throw new BadRequestException(
      'Number of infants cannot exceed number of accompanying adults',
    );
  }

  const seatedCount = adults + children;
  if (seatedCount < 1 || seatedCount > 9) {
    throw new BadRequestException(
      'Seated passengers (adults + children) must be between 1 and 9',
    );
  }
  if (explicitSeated !== undefined && explicitSeated !== seatedCount) {
    throw new BadRequestException(
      `passengerCount (${explicitSeated}) must equal adults + children (${seatedCount})`,
    );
  }

  return {
    adults,
    children,
    infants,
    seatedCount,
    totalTravelers: seatedCount + infants,
  };
}

export function calculateFlightFareBreakdown(
  baseFarePerPassenger: number,
  counts: Pick<PassengerCounts, 'seatedCount' | 'infants'>,
): {
  baseFarePerPassenger: number;
  infantFarePerPassenger: number;
  infantTotal: number;
  baseTotal: number;
} {
  const roundedBase = Math.round(baseFarePerPassenger * 100) / 100;
  const infantFarePerPassenger = Math.round(roundedBase * 0.1 * 100) / 100;
  const infantTotal = Math.round(infantFarePerPassenger * counts.infants * 100) / 100;
  const seatedTotal = Math.round(roundedBase * counts.seatedCount * 100) / 100;
  const baseTotal = Math.round((seatedTotal + infantTotal) * 100) / 100;

  return {
    baseFarePerPassenger: roundedBase,
    infantFarePerPassenger,
    infantTotal,
    baseTotal,
  };
}

export function calculateAgeYearsOnDate(
  dobIso: string,
  referenceIso: string,
): number {
  const [dobY, dobM, dobD] = dobIso.split('-').map(Number);
  const [refY, refM, refD] = referenceIso.split('-').map(Number);
  let age = refY - dobY;
  if (refM < dobM || (refM === dobM && refD < dobD)) {
    age -= 1;
  }
  return age;
}

export function validatePassengerAgesAndCounts(
  passengers: Array<{
    dateOfBirth: string;
    passengerType?: PassengerType;
  }>,
  referenceDateIso: string,
  expectedCounts: PassengerCounts,
): void {
  if (passengers.length !== expectedCounts.totalTravelers) {
    throw new BadRequestException(
      `Expected ${expectedCounts.totalTravelers} passenger(s) (${expectedCounts.adults} adult, ${expectedCounts.children} child, ${expectedCounts.infants} infant), but received ${passengers.length}`,
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const actual = {
    [PassengerType.ADULT]: 0,
    [PassengerType.CHILD]: 0,
    [PassengerType.INFANT]: 0,
  };

  for (const passenger of passengers) {
    if (passenger.dateOfBirth > todayIso) {
      throw new BadRequestException(
        `Passenger dateOfBirth '${passenger.dateOfBirth}' cannot be in the future`,
      );
    }
    if (passenger.dateOfBirth > referenceDateIso) {
      throw new BadRequestException(
        `Passenger dateOfBirth '${passenger.dateOfBirth}' cannot be after flight departure date`,
      );
    }

    const type = passenger.passengerType ?? PassengerType.ADULT;
    actual[type] += 1;

    const age = calculateAgeYearsOnDate(passenger.dateOfBirth, referenceDateIso);
    if (type === PassengerType.ADULT && age < 12) {
      throw new BadRequestException(
        `Adult passenger must be at least 12 years old on departure (${referenceDateIso}); computed age is ${age}`,
      );
    }
    if (type === PassengerType.CHILD && (age < 2 || age > 11)) {
      throw new BadRequestException(
        `Child passenger must be between 2 and 11 years old on departure (${referenceDateIso}); computed age is ${age}`,
      );
    }
    if (type === PassengerType.INFANT && (age < 0 || age >= 2)) {
      throw new BadRequestException(
        `Infant passenger must be under 2 years old on departure (${referenceDateIso}); computed age is ${age}`,
      );
    }
  }

  if (
    actual[PassengerType.ADULT] !== expectedCounts.adults ||
    actual[PassengerType.CHILD] !== expectedCounts.children ||
    actual[PassengerType.INFANT] !== expectedCounts.infants
  ) {
    throw new BadRequestException(
      `Passenger types must match reservation breakdown: expected ${expectedCounts.adults} adult(s), ${expectedCounts.children} child(ren), ${expectedCounts.infants} infant(s)`,
    );
  }
}
