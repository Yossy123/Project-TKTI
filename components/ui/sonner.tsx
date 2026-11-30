"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      toastOptions={{
        classNames: {
          toast: "rounded-2xl border border-slate-200 shadow-lg font-sans",
        },
      }}
      {...props}
    />
  );
}
