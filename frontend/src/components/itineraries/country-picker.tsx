import { useMemo } from "react";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import { labelClass } from "./itinerary-ui";

const countries = [...new Set(OFFICIAL_AIRPORTS.map((airport) => airport.country))].sort();

export function CountryPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const selectedSet = useMemo(() => new Set(value), [value]);

  return (
    <fieldset>
      <legend className={labelClass}>Destination countries</legend>
      <div className="mt-2.5 grid gap-x-3 gap-y-2.5 text-sm sm:grid-cols-2">
        {countries.map((name) => (
          <EditorialCheckbox
            key={name}
            checked={selectedSet.has(name)}
            onChange={(checked) =>
              onChange(checked ? [...value, name] : value.filter((item) => item !== name))
            }
          >
            {name}
          </EditorialCheckbox>
        ))}
      </div>
    </fieldset>
  );
}
