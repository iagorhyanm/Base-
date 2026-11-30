import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { rootCall } from "../../data/store";
import { attempt, toast } from "../../components/Toast";
import { RootLogo, type RootQuestion } from "./common";
import { BackButton } from "../../components/BackButton";

export type Quiz = { id: string; data: { title: string; questions: RootQuestion[] }; updated: number };

export const listQuizzes = async () =>
  (await rootCall<Quiz[]>("list", { col: "root_quizzes" })).sort((a, b) => b.updated - a.updated);

export async function startGame(quizId: string, navigate: (to: string) => void) {
  const { id } = await rootCall<{ id: string }>("rootStart", { quizId });
  navigate(`/root/telao/${id}`);
}

export default function RootLista() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const load = () => listQuizzes().then(setQuizzes).catch(() => setQuizzes([]));
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="root-wide">
      <header className="row" style={{ padding: "16px 28px", borderBottom: "1px solid var(--line)", gap: 16, flexWrap: "wrap" }}>
        <BackButton />
        <h1 style={{ margin: 0 }}><RootLogo size={24} /></h1>
        <span className="grow" />
        <Link to="/root/criar" className="pill lime"><Plus size={18} aria-hidden="true" /> Criar quiz</Link>
      </header>
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "24px 20px" }} className="stack">
        <h2 className="eyebrow" style={{ margin: 0 }}>Seus quizzes</h2>
        {quizzes === null && <p className="muted">Carregando...</p>}
        {quizzes?.length === 0 && <p className="muted">Nenhum quiz ainda. Crie o primeiro!</p>}
        {quizzes?.map((q) => (
          <article key={q.id} className="card row" style={{ gap: 12, flexWrap: "wrap" }}>
            <div className="grow" style={{ minWidth: 200 }}>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{q.data.title || "Sem nome"}</div>
              <div className="small muted">{q.data.questions?.length ?? 0} perguntas</div>
            </div>
            <button type="button" className="pill lime sm" onClick={() => attempt(() => startGame(q.id, navigate))}>
              <Play size={16} aria-hidden="true" /> Iniciar ao vivo
            </button>
            <Link to={`/root/editar/${q.id}`} className="icon-btn" aria-label={`Editar ${q.data.title}`}><Pencil size={18} aria-hidden="true" /></Link>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Duplicar ${q.data.title}`}
              onClick={() =>
                attempt(async () => {
                  await rootCall("create", { col: "root_quizzes", data: { ...q.data, title: `${q.data.title} (cópia)` } });
                  await load();
                }, "Quiz duplicado")
              }
            >
              <Copy size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Apagar ${q.data.title}`}
              onClick={() => {
                if (!confirm(`Apagar o quiz "${q.data.title}"?`)) return;
                attempt(async () => {
                  await rootCall("remove", { col: "root_quizzes", id: q.id });
                  await load();
                }).then((ok) => ok && toast("Quiz apagado"));
              }}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </article>
        ))}
      </main>
    </div>
  );
}
