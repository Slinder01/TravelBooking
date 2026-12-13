import { OFFICIAL_AIRPORTS, resolveAirportImageUrl } from "@/lib/airports-data";

const VERIFIED_ROOM_FALLBACKS = [
  "https://images.unsplash.com/photo-1605346434674-a440ca4dc4c0?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1698927100805-2a32718a7e05?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1549488497-f4bf0a7f8aee?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1639678349557-ffe5bed73ce7?auto=format&fit=crop&w=900&q=80",
];

const DEFAULT_HOTEL_FALLBACK =
  "https://images.unsplash.com/photo-1663344552935-5bdbaa92454b?auto=format&fit=crop&w=1200&q=80";

function isValidImageUrl(url?: string): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/")
  );
}

export function resolveCityFallbackImage(city?: string): string {
  if (city) {
    const normalized = city.trim().toLowerCase();
    const match = OFFICIAL_AIRPORTS.find(
      (a) =>
        a.city.toLowerCase() === normalized ||
        a.iataCode.toLowerCase() === normalized
    );
    if (match) {
      const url = resolveAirportImageUrl(match.iataCode);
      if (url) return url;
    }
  }
  return DEFAULT_HOTEL_FALLBACK;
}

export function resolveHotelImages(images?: string[], city?: string): string[] {
  const valid = (images ?? []).filter(isValidImageUrl);
  if (valid.length > 0) return valid;
  return [resolveCityFallbackImage(city)];
}

export function resolveRoomImage(
  roomImages?: string[],
  index = 0,
  hotelImages?: string[]
): string {
  const validRoom = (roomImages ?? []).filter(isValidImageUrl);
  if (validRoom.length > 0) return validRoom[0];

  const validHotel = (hotelImages ?? []).filter(isValidImageUrl);
  if (validHotel.length > 1) return validHotel[(index + 1) % validHotel.length];
  if (validHotel.length === 1) return validHotel[0];

  return VERIFIED_ROOM_FALLBACKS[index % VERIFIED_ROOM_FALLBACKS.length];
}
