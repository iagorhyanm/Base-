import { Route, Routes } from "react-router-dom";
import { LyricsInicio, LyricsLetra, LyricsLetras, LyricsSabado, LyricsSabados } from "./LyricsPainel";

export default function LyricsRoutes() {
  return (
    <Routes>
      <Route path="/lyrics" element={<LyricsInicio />} />
      <Route path="/lyrics/letras" element={<LyricsLetras />} />
      <Route path="/lyrics/letras/:id" element={<LyricsLetra />} />
      <Route path="/lyrics/sabado" element={<LyricsSabados />} />
      <Route path="/lyrics/sabado/:id" element={<LyricsSabado />} />
    </Routes>
  );
}
