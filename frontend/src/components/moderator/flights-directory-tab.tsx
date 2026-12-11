import { FlightDetail } from "@/types/flights";
import { AirplaneIcon } from "@/components/ui/icons";

export function FlightsDirectoryTab({
  airlineName,
  flights,
}: {
  airlineName: string;
  flights: FlightDetail[];
}) {
  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-4">
        <h2 className="text-base font-bold text-[var(--ink)]">Scheduled Flights Directory</h2>
        <p className="text-xs text-[var(--muted)]">Overview of scheduled flight operations for {airlineName}.</p>
      </div>
      {flights.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <AirplaneIcon className="w-8 h-8 text-[var(--muted)] mx-auto" />
          <p className="text-xs font-medium text-[var(--muted)]">No flights currently scheduled for {airlineName}.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--rule)] text-[var(--muted)]">
                <th className="py-2 font-semibold">Flight #</th>
                <th className="py-2 font-semibold">Route</th>
                <th className="py-2 font-semibold">Local Times</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {flights.map((f) => (
                <tr key={f._id} className="text-[var(--ink)]">
                  <td className="py-3 font-bold">{f.flightNumber}</td>
                  <td className="py-3">{f.departureAirportIata} → {f.arrivalAirportIata}</td>
                  <td className="py-3 tabular-nums">{f.departureDateLocal} · {f.departureTimeLocal}</td>
                  <td className="py-3"><span className="px-2 py-0.5 text-[10px] rounded-none bg-[var(--panel-gray)] font-semibold">{f.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
