"use client";
import { useState } from "react";

type Photo = { id: string; caption: string; url: string };

// The "Work gallery" card and its photo viewer, as in the UI.
export function Gallery({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = photos.length;
  return (
    <>
      <div className="c g" style={{ gap: 12 }}>
        <h2 className="h2" style={{ margin: 0 }}>Work gallery</h2>
        {n === 0 ? <p className="m" style={{ margin: 0 }}>This vendor has not added photos of their work yet.</p> : (
          <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
            {photos.map((p, i) => (
              <button key={p.id} type="button" className="ph ph-gallery" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${n}: ${p.caption}`} style={{ border: 0, cursor: "zoom-in", padding: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.caption} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </button>
            ))}
          </div>
        )}
      </div>
      {open !== null && photos[open] ? (
        <div className="modal-back" onClick={() => setOpen(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Photo viewer" style={{ width: "min(720px,100%)" }} onClick={(e) => e.stopPropagation()}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Photo {open + 1} of {n}</b><button type="button" className="o" style={{ minHeight: 36 }} onClick={() => setOpen(null)}>Close</button></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[open].url} alt={photos[open].caption} style={{ width: "100%", borderRadius: 8, aspectRatio: "4 / 3", objectFit: "cover" }} />
            <p className="m" style={{ margin: 0 }}>{photos[open].caption}</p>
            <div className="r" style={{ justifyContent: "space-between" }}>
              <button type="button" className="o" onClick={() => setOpen((open + n - 1) % n)}>Previous</button>
              <button type="button" className="o" onClick={() => setOpen((open + 1) % n)}>Next</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
