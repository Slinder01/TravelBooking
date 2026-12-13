import { CabinClass } from '../flights/schemas/flight.schema';

export interface CabinSeatLayout {
  startRow: number;
  columns: readonly string[];
  aisleAfterIndices: readonly number[];
}

export interface SeatCell {
  seatNumber: string;
  column: string;
  occupied: boolean;
  position: 'window' | 'aisle' | 'middle';
}

export interface SeatMapRow {
  rowNumber: number;
  seats: SeatCell[];
}

export interface CabinSeatMap {
  cabinClass: CabinClass;
  columns: string[];
  aisleAfterIndices: number[];
  totalSeats: number;
  occupiedCount: number;
  availableCount: number;
  rows: SeatMapRow[];
}

export const CABIN_LAYOUTS: Record<CabinClass, CabinSeatLayout> = {
  [CabinClass.FIRST]: {
    startRow: 1,
    columns: ['A', 'D', 'G', 'K'],
    aisleAfterIndices: [0, 2],
  },
  [CabinClass.BUSINESS]: {
    startRow: 11,
    columns: ['A', 'C', 'D', 'F'],
    aisleAfterIndices: [1],
  },
  [CabinClass.PREMIUM_ECONOMY]: {
    startRow: 21,
    columns: ['A', 'B', 'C', 'D', 'E', 'F'],
    aisleAfterIndices: [2],
  },
  [CabinClass.ECONOMY]: {
    startRow: 31,
    columns: ['A', 'B', 'C', 'D', 'E', 'F'],
    aisleAfterIndices: [2],
  },
};

function getSeatPosition(
  colIndex: number,
  columnsLength: number,
  aisleAfterIndices: readonly number[],
): 'window' | 'aisle' | 'middle' {
  if (colIndex === 0 || colIndex === columnsLength - 1) {
    return 'window';
  }
  if (
    aisleAfterIndices.includes(colIndex) ||
    aisleAfterIndices.includes(colIndex - 1)
  ) {
    return 'aisle';
  }
  return 'middle';
}

export function generateCabinSeatMap(
  cabinClass: CabinClass,
  seatCount: number,
  takenSeats: string[] = [],
): CabinSeatMap {
  const layout = CABIN_LAYOUTS[cabinClass] ?? CABIN_LAYOUTS[CabinClass.ECONOMY];
  const safeCount = Math.max(0, Math.floor(seatCount));
  const takenSet = new Set(
    (takenSeats ?? [])
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .map((s) => s.trim().toUpperCase()),
  );

  const colsPerRow = layout.columns.length;
  const totalRows = Math.ceil(safeCount / colsPerRow);
  const rows: SeatMapRow[] = [];
  let generated = 0;
  let occupiedCount = 0;

  for (let rowOffset = 0; rowOffset < totalRows; rowOffset += 1) {
    const rowNumber = layout.startRow + rowOffset;
    const seats: SeatCell[] = [];

    for (let colIdx = 0; colIdx < colsPerRow && generated < safeCount; colIdx += 1) {
      const column = layout.columns[colIdx];
      const seatNumber = `${rowNumber}${column}`;
      const occupied = takenSet.has(seatNumber);
      if (occupied) {
        occupiedCount += 1;
      }

      seats.push({
        seatNumber,
        column,
        occupied,
        position: getSeatPosition(colIdx, colsPerRow, layout.aisleAfterIndices),
      });
      generated += 1;
    }

    rows.push({ rowNumber, seats });
  }

  return {
    cabinClass,
    columns: [...layout.columns],
    aisleAfterIndices: [...layout.aisleAfterIndices],
    totalSeats: safeCount,
    occupiedCount,
    availableCount: Math.max(0, safeCount - occupiedCount),
    rows,
  };
}

export function isValidSeatForCabin(
  cabinClass: CabinClass,
  seatCount: number,
  seatNumber: string,
): boolean {
  if (!seatNumber || typeof seatNumber !== 'string') {
    return false;
  }
  const safeCount = Math.max(0, Math.floor(seatCount));
  if (safeCount <= 0) {
    return false;
  }

  const normalized = seatNumber.trim().toUpperCase();
  const match = /^([1-9]\d*)([A-Z])$/.exec(normalized);
  if (!match) {
    return false;
  }

  const layout = CABIN_LAYOUTS[cabinClass];
  if (!layout) {
    return false;
  }

  const rowNumber = Number(match[1]);
  const col = match[2];
  const colIndex = layout.columns.indexOf(col);
  if (colIndex === -1) {
    return false;
  }

  const rowOffset = rowNumber - layout.startRow;
  if (rowOffset < 0) {
    return false;
  }

  const seatIndex = rowOffset * layout.columns.length + colIndex;
  return seatIndex >= 0 && seatIndex < safeCount;
}
