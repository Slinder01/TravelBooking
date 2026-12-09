/**
 * Normalizes airline name or IATA code to a known carrier key.
 */
export function identifyCarrier(name: string = "", iata: string = ""): string {
  const n = name.trim().toLowerCase();
  const c = iata.trim().toUpperCase();

  if (c === "MS" || n.includes("egyptair") || n.includes("egypt air")) return "EGYPTAIR";
  if (c === "EK" || n.includes("emirates")) return "EMIRATES";
  if (c === "BA" || n.includes("british airways") || n.includes("british")) return "BRITISH_AIRWAYS";
  if (c === "LH" || n.includes("lufthansa")) return "LUFTHANSA";
  if (c === "SV" || n.includes("saudia") || n.includes("saudi")) return "SAUDIA";
  if (c === "AF" || n.includes("air france") || n.includes("airfrance")) return "AIR_FRANCE";
  if (c === "JL" || c === "JAL" || n.includes("japan airlines") || n.includes("jal")) return "JAL";
  if (c === "QR" || n.includes("qatar airways") || n.includes("qatar")) return "QATAR";
  if (c === "DL" || n.includes("delta")) return "DELTA";
  if (c === "VY" || n.includes("voya")) return "VOYA";

  return "UNKNOWN";
}
