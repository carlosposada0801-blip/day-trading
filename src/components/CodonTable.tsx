import { codonToAA } from "../bio";

const ORDER = ["U", "C", "A", "G"];

/** The standard codon table, generated from bio.ts. Optionally highlights one codon. */
export function CodonTable({ highlight }: { highlight?: string }) {
  return (
    <div className="codon-table-wrap">
      <table className="codon-table">
        <caption>Read the codon 5′→3′: 1st base = row, 2nd base = column, 3rd base = line in the box.</caption>
        <thead><tr><th scope="col">1st</th>{ORDER.map((b) => <th key={b} scope="col">2nd: {b}</th>)}</tr></thead>
        <tbody>
          {ORDER.map((first) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {ORDER.map((second) => (
                <td key={second}>
                  {ORDER.map((third) => {
                    const c = first + second + third;
                    const aa = codonToAA(c);
                    return <div key={c} className={`codon-cell ${c === highlight ? "hl" : ""} ${aa === "stop" ? "stopc" : ""} ${c === "AUG" ? "startc" : ""}`}>
                      <code>{c}</code> <span>{aa === "stop" ? "STOP" : aa}</span></div>;
                  })}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">AUG = Met = start. UAA, UAG, UGA = stop (no tRNA; a release factor binds).</p>
    </div>
  );
}

export function CodonTableButton({ highlight }: { highlight?: string }) {
  return (
    <details className="codon-panel">
      <summary className="btn small">📖 Codon table</summary>
      <CodonTable highlight={highlight} />
    </details>
  );
}
