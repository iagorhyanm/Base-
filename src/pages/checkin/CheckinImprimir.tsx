import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { callServer } from "../../data/store";
import { type CheckinCode, qrDataUrl, resumoHorario } from "./common";
import { Logo } from "../../components/Logo";

/** Página A4 limpa, com o QR fixo (vale o período todo), o nome e os pontos. */
export default function CheckinImprimir() {
  const { id } = useParams();
  const [code, setCode] = useState<CheckinCode | null>(null);
  const [img, setImg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    callServer<{ token: string; code: CheckinCode }>("checkinToken", { codeId: id, fixed: true })
      .then(async (r) => {
        setCode(r.code);
        setImg(await qrDataUrl(r.token, 1200));
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Não deu para gerar o QR."));
  }, [id]);

  if (err) return <p style={{ padding: 40 }}>{err}</p>;
  if (!code) return <p style={{ padding: 40 }}>Gerando o QR...</p>;

  return (
    <div className="print-page">
      <style>{`
        @page { size: A4; margin: 16mm; }
        .print-page { background: #fff; color: #07110B; min-height: 100dvh; padding: 32px; display: flex; flex-direction: column; align-items: center; gap: 18px; text-align: center; }
        .print-page img { width: min(150mm, 90vw); height: auto; }
        @media print { .no-print { display: none !important; } .print-page { min-height: auto; padding: 0; } }
      `}</style>
      <div className="row" style={{ gap: 14, alignItems: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26 }}>
        <Logo height={30} color="#000" /> CHECK-IN
      </div>
      <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 44, lineHeight: 1 }}>{code.name.toUpperCase()}</div>
      <div style={{ fontSize: 22, fontWeight: 800 }}>+{code.points} pontos · só vale na {code.placeLabel}</div>
      <img src={img} alt="QR Code de check-in" />
      <div style={{ fontSize: 18 }}>Abra o app da Base, toque em <b>Check-in</b> e aponte a câmera.</div>
      <div style={{ fontSize: 14, color: "#3D4A3F" }}>{resumoHorario(code)}</div>
      <button type="button" className="pill lime no-print" onClick={() => window.print()}>Imprimir</button>
    </div>
  );
}
