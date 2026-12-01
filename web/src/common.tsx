import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Asset } from "./data";
import { assetUrl } from "./data";
export function Source({
  name,
  children,
}: {
  name: Asset;
  children?: ReactNode;
}) {
  return (
    <a
      className="source"
      href={assetUrl(name)}
      target="_blank"
      rel="noreferrer"
    >
      {children || `Open ${name}`} <span aria-hidden="true">↗</span>
    </a>
  );
}
export function Status({
  error,
  retry,
}: {
  error?: string;
  retry: () => void;
}) {
  return (
    <div className="status" role={error ? "alert" : "status"}>
      {error ? (
        <>
          <p>{error}</p>
          <button onClick={retry}>Retry</button>
        </>
      ) : (
        "Loading study evidence…"
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => {
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby="dialog-title"
    >
      <header>
        <h2 id="dialog-title">{title}</h2>
        <button autoFocus onClick={close} aria-label="Close dialog">
          Close ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Evidence({ value }: { value: unknown }) {
  return <pre>{JSON.stringify(value, null, 2)}</pre>;
}
