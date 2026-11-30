"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        callbacks?: {
          onSuccess?: () => void;
          onPending?: () => void;
          onError?: () => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

interface SnapPayButtonProps {
  snapToken: string;
  snapScriptUrl: string;
  clientKey: string;
}

export function SnapPayButton({
  snapToken,
  snapScriptUrl,
  clientKey,
}: SnapPayButtonProps) {
  const router = useRouter();

  function handlePay() {
    if (!window.snap) {
      toast.error("Popup pembayaran masih dimuat, coba ketuk sekali lagi.");
      return;
    }

    window.snap.pay(snapToken, {
      onSuccess: () => {
        toast.success("Pembayaran berhasil!");
        router.refresh();
      },
      onPending: () => {
        toast.info("Menunggu penyelesaian pembayaran.");
        router.refresh();
      },
      onError: () => {
        toast.error("Pembayaran gagal. Kamu bisa mencoba lagi.");
        router.refresh();
      },
      onClose: () => {
        router.refresh();
      },
    });
  }

  return (
    <>
      {clientKey && (
        <Script
          src={snapScriptUrl}
          data-client-key={clientKey}
          strategy="afterInteractive"
        />
      )}
      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={handlePay}
      >
        <CreditCard className="h-5 w-5" />
        Lanjutkan Pembayaran
      </Button>
    </>
  );
}
