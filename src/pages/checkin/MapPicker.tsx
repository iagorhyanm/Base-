import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/** Pino em SVG (evita as imagens padrão do Leaflet, que se perdem no build). */
const pin = L.divIcon({
  className: "",
  iconSize: [32, 40],
  iconAnchor: [16, 40],
  html: '<svg width="32" height="40" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 39s13-13 13-23A13 13 0 0 0 3 16c0 10 13 23 13 23z" fill="#07110B" stroke="#C6F432" stroke-width="2.5"/><circle cx="16" cy="16" r="5" fill="#C6F432"/></svg>',
});

interface Props {
  lat: number;
  lng: number;
  radius: number;
  onMove: (lat: number, lng: number) => void;
}

/** Mapa (OpenStreetMap, sem chave) com pino arrastável e o círculo do raio. */
export function MapPicker({ lat, lng, radius, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const circle = useRef<L.Circle | null>(null);
  const moveRef = useRef(onMove);
  moveRef.current = onMove;

  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([lat, lng], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(m);
    circle.current = L.circle([lat, lng], { radius, color: "#5E8F1D", weight: 2.5, fillColor: "#C6F432", fillOpacity: 0.35 }).addTo(m);
    marker.current = L.marker([lat, lng], { draggable: true, icon: pin, keyboard: true, title: "Local do check-in (arraste)" }).addTo(m);
    marker.current.on("drag", (e) => circle.current?.setLatLng((e.target as L.Marker).getLatLng()));
    marker.current.on("dragend", (e) => {
      const p = (e.target as L.Marker).getLatLng();
      moveRef.current(p.lat, p.lng);
    });
    m.on("click", (e: L.LeafletMouseEvent) => moveRef.current(e.latlng.lat, e.latlng.lng));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // O mapa é criado uma vez; posição e raio são atualizados abaixo.
  }, []);

  useEffect(() => {
    marker.current?.setLatLng([lat, lng]);
    circle.current?.setLatLng([lat, lng]);
    map.current?.panTo([lat, lng]);
  }, [lat, lng]);

  useEffect(() => {
    circle.current?.setRadius(radius);
  }, [radius]);

  return <div ref={box} role="application" aria-label="Mapa: toque ou arraste o pino para marcar onde o check-in vale" style={{ height: 260, borderRadius: 18, overflow: "hidden", background: "#E9E4D6" }} />;
}
