"use client";
export function Message({ title, body, actions }: {
  title: string; body: string;
  actions: { label: string; primary?: boolean; disabled?: boolean; onClick: () => void }[];
}) {
  return <div className="safe flex h-full items-center justify-center overflow-y-auto">
    <div className="flex w-[min(560px,94%)] flex-col gap-3 text-center">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="text-base leading-relaxed text-[#dfe3f5]">{body}</p>
      <div className="flex flex-wrap justify-center gap-3">{actions.map((a) =>
        <button key={a.label} type="button" disabled={a.disabled} className={`btn ${a.primary ? "btn-primary" : ""}`} onClick={a.onClick}>{a.label}</button>
      )}</div>
    </div>
  </div>;
}
