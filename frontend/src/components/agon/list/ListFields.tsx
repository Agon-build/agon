"use client";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

type Extra = { label: string; hint?: string; error?: string };
const CONTROL = "mt-1 block w-full bg-transparent text-[17px] leading-[24px] text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none";

/// The R2 field box with room for a hint and what is wrong with the value.
function Box({ id, label, hint, error, children }: Extra & { id: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-[20px] border focus-within:ring-2 focus-within:ring-[color:var(--r2-action)] ${error ? "border-[color:var(--r2-error)]" : "border-[color:var(--r2-stroke)]"}`}>
      <label className={`block px-4 pt-4 ${hint || error ? "pb-1" : "pb-4"}`}>
        <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{label}</span>
        {children}
      </label>
      {hint || error ? (
        <div id={`${id}-note`} className="px-4 pb-4 text-[13px] leading-[18px]">
          {hint ? <p className="text-[color:var(--r2-muted)]">{hint}</p> : null}
          {error ? <p className="mt-1 font-medium text-[color:var(--r2-error)]">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

const described = (id: string, { hint, error }: Extra) => ({ "aria-invalid": error ? true : undefined, "aria-describedby": hint || error ? `${id}-note` : undefined });

export function TextField({ label, hint, error, ...input }: Extra & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <Box id={id} label={label} hint={hint} error={error}><input {...input} {...described(id, { label, hint, error })} className={`${CONTROL} min-h-7`} /></Box>;
}

export function AreaField({ label, hint, error, ...input }: Extra & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Box id={id} label={label} hint={hint} error={error}><textarea rows={3} {...input} {...described(id, { label, hint, error })} className={`${CONTROL} resize-y`} /></Box>;
}

export function SelectField({ label, hint, error, children, ...input }: Extra & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return <Box id={id} label={label} hint={hint} error={error}><select {...input} {...described(id, { label, hint, error })} className={`${CONTROL} -mb-2 -ml-1 min-h-11 bg-canvas`}>{children}</select></Box>;
}
