import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";

// Fix default marker icons (Leaflet + bundlers)
const DefaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

const userIcon = L.divIcon({
  className: "user-location-marker",
  html: `<div style="width:18px;height:18px;border-radius:50%;background:hsl(173 58% 39%);border:3px solid white;box-shadow:0 0 0 2px hsl(173 58% 39%);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

interface MapItem {
  id: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  address: string | null;
}

interface ItemsMapProps {
  items: MapItem[];
  userPosition: { lat: number; lng: number } | null;
  radiusKm: number;
}

const FitBounds = ({ items, user }: { items: MapItem[]; user: { lat: number; lng: number } | null }) => {
  const map = useMap();
  useEffect(() => {
    const points: [number, number][] = [];
    if (user) points.push([user.lat, user.lng]);
    items.forEach((i) => {
      if (i.latitude != null && i.longitude != null) points.push([i.latitude, i.longitude]);
    });
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 13);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
    }
  }, [items, user, map]);
  return null;
};

const ItemsMap = ({ items, userPosition, radiusKm }: ItemsMapProps) => {
  const navigate = useNavigate();
  const { t } = useI18n();

  const center: [number, number] = userPosition
    ? [userPosition.lat, userPosition.lng]
    : [41.9028, 12.4964]; // Rome fallback

  const validItems = useMemo(
    () => items.filter((i) => i.latitude != null && i.longitude != null),
    [items]
  );

  return (
    <div className="w-full h-[60vh] sm:h-[70vh] rounded-xl overflow-hidden border border-border">
      <MapContainer center={center} zoom={13} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {userPosition && (
          <>
            <Marker position={[userPosition.lat, userPosition.lng]} icon={userIcon}>
              <Popup>{t("loc.your_position")}</Popup>
            </Marker>
            <Circle
              center={[userPosition.lat, userPosition.lng]}
              radius={radiusKm * 1000}
              pathOptions={{ color: "hsl(173 58% 39%)", fillColor: "hsl(173 58% 39%)", fillOpacity: 0.08, weight: 1.5 }}
            />
          </>
        )}
        {validItems.map((item) => (
          <Marker key={item.id} position={[item.latitude!, item.longitude!]}>
            <Popup>
              <div className="space-y-2 min-w-[180px]">
                {item.image_url && (
                  <img src={item.image_url} alt={item.title} className="w-full h-24 object-cover rounded" />
                )}
                <div className="font-semibold text-sm">{item.title}</div>
                {item.address && <div className="text-xs text-muted-foreground">{item.address}</div>}
                <button
                  onClick={() => navigate(`/item/${item.id}`)}
                  className="w-full bg-primary text-primary-foreground text-xs font-medium py-1.5 rounded hover:opacity-90"
                >
                  {t("items.token") ? "Vedi oggetto" : "Open"}
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
        <FitBounds items={validItems} user={userPosition} />
      </MapContainer>
    </div>
  );
};

export default ItemsMap;
