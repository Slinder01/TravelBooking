import { Airport } from "@/types/flights";

const UNSPLASH_PORTRAIT_PARAMS = "w=600&h=750&q=85&fm=webp&fit=crop";

export const DESTINATION_IMAGE_BY_IATA: Record<string, string> = {
  CAI: `https://images.unsplash.com/photo-1719659018185-8a239c35fb4a?${UNSPLASH_PORTRAIT_PARAMS}`,
  DXB: `https://images.unsplash.com/photo-1518684079-3c830dcef090?${UNSPLASH_PORTRAIT_PARAMS}`,
  LHR: `https://images.unsplash.com/photo-1454793147212-9e7e57e89a4f?${UNSPLASH_PORTRAIT_PARAMS}`,
  JFK: `https://images.unsplash.com/photo-1500916434205-0c77489c6cf7?${UNSPLASH_PORTRAIT_PARAMS}`,
  CDG: `https://images.unsplash.com/photo-1549144511-f099e773c147?${UNSPLASH_PORTRAIT_PARAMS}`,
  FRA: `https://images.unsplash.com/photo-1677741448616-d2d52587dbc6?${UNSPLASH_PORTRAIT_PARAMS}`,
  BER: `https://images.unsplash.com/photo-1560969184-10fe8719e047?${UNSPLASH_PORTRAIT_PARAMS}`,
  HND: `https://images.unsplash.com/photo-1558240077-e33b10a16a64?${UNSPLASH_PORTRAIT_PARAMS}`,
  RUH: `https://images.unsplash.com/photo-1669101564304-1da32c23f8ec?${UNSPLASH_PORTRAIT_PARAMS}`,
};

export function resolveAirportImageUrl(iataCode: string, explicitUrl?: string): string | undefined {
  if (explicitUrl && explicitUrl.trim()) return explicitUrl.trim();
  return DESTINATION_IMAGE_BY_IATA[iataCode.trim().toUpperCase()];
}

export const OFFICIAL_AIRPORTS: Airport[] = [
  {
    iataCode: "CAI",
    name: "Cairo International Airport",
    city: "Cairo",
    country: "Egypt",
    timezone: "Africa/Cairo",
    imageUrl: DESTINATION_IMAGE_BY_IATA.CAI,
  },
  {
    iataCode: "DXB",
    name: "Dubai International Airport",
    city: "Dubai",
    country: "United Arab Emirates",
    timezone: "Asia/Dubai",
    imageUrl: DESTINATION_IMAGE_BY_IATA.DXB,
  },
  {
    iataCode: "LHR",
    name: "Heathrow Airport",
    city: "London",
    country: "United Kingdom",
    timezone: "Europe/London",
    imageUrl: DESTINATION_IMAGE_BY_IATA.LHR,
  },
  {
    iataCode: "JFK",
    name: "John F. Kennedy International Airport",
    city: "New York",
    country: "United States",
    timezone: "America/New_York",
    imageUrl: DESTINATION_IMAGE_BY_IATA.JFK,
  },
  {
    iataCode: "CDG",
    name: "Charles de Gaulle Airport",
    city: "Paris",
    country: "France",
    timezone: "Europe/Paris",
    imageUrl: DESTINATION_IMAGE_BY_IATA.CDG,
  },
  {
    iataCode: "FRA",
    name: "Frankfurt Airport",
    city: "Frankfurt",
    country: "Germany",
    timezone: "Europe/Berlin",
    imageUrl: DESTINATION_IMAGE_BY_IATA.FRA,
  },
  {
    iataCode: "BER",
    name: "Berlin Brandenburg Airport",
    city: "Berlin",
    country: "Germany",
    timezone: "Europe/Berlin",
    imageUrl: DESTINATION_IMAGE_BY_IATA.BER,
  },
  {
    iataCode: "HND",
    name: "Tokyo Haneda Airport",
    city: "Tokyo",
    country: "Japan",
    timezone: "Asia/Tokyo",
    imageUrl: DESTINATION_IMAGE_BY_IATA.HND,
  },
  {
    iataCode: "RUH",
    name: "King Khalid International Airport",
    city: "Riyadh",
    country: "Saudi Arabia",
    timezone: "Asia/Riyadh",
    imageUrl: DESTINATION_IMAGE_BY_IATA.RUH,
  },
];

export function getAirportCity(iata: string): string {
  const match = OFFICIAL_AIRPORTS.find((a) => a.iataCode === iata);
  return match ? match.city : iata;
}
