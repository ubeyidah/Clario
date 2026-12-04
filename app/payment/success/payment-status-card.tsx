"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, LoaderCircle, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { refreshPaymentStatus } from "@/app/payment/success/actions";

type PaymentStatus =
  | "CREATING"
  | "AWAITING_PAYMENT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELED"
  | "EXPIRED"
  | "FAILED"
  | null;

type Props = { paymentId: string | null; initialStatus: PaymentStatus; initialReason: string | null };

const statusContent: Record<Exclude<PaymentStatus, null>, { title: string; message: string; tone: string; icon: typeof Clock3 }> = {
  CREATING: { title: "Checking your payment", message: "Your checkout is being prepared. Refresh in a moment to check for an update.", tone: "text-amber-600", icon: Clock3 },
  AWAITING_PAYMENT: { title: "Payment awaiting review", message: "We received your checkout. Once our team verifies the transfer, your course access will be updated.", tone: "text-amber-600", icon: Clock3 },
  SUBMITTED: { title: "Payment under review", message: "Your payment details were submitted and are being reviewed. You’ll get an update within the next few hours.", tone: "text-amber-600", icon: Clock3 },
  APPROVED: { title: "Payment approved", message: "Your payment is confirmed and your course enrollment is active.", tone: "text-green-600", icon: CheckCircle2 },
  REJECTED: { title: "Payment rejected", message: "The payment could not be verified. Review the reason below, then contact us if you need help.", tone: "text-red-600", icon: XCircle },
  CANCELED: { title: "Payment canceled", message: "This payment was canceled. You can return to the course and start a new checkout.", tone: "text-muted-foreground", icon: XCircle },
  EXPIRED: { title: "Payment session expired", message: "This checkout session expired before payment was confirmed. You can start a new checkout from the course page.", tone: "text-muted-foreground", icon: AlertCircle },
  FAILED: { title: "Payment could not be started", message: "We couldn't complete the checkout. Please try again from the course page.", tone: "text-red-600", icon: AlertCircle },
};

export function PaymentStatusCard({ paymentId, initialStatus, initialReason }: Props) {
  const [status, setStatus] = useState<PaymentStatus>(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const current = status ? statusContent[status] : null;
  const Icon = current?.icon ?? Clock3;

  function refresh() {
    if (!paymentId) return;
    setRefreshMessage(null);
    startTransition(async () => {
      const result = await refreshPaymentStatus(paymentId);
      if (result.ok) {
        setStatus(result.status);
        setReason(result.reason);
        setRefreshMessage("Payment status checked just now.");
      } else {
        setRefreshMessage(result.message);
      }
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-lg rounded-2xl border bg-card shadow-sm">
        <CardContent className="flex flex-col items-center gap-5 py-10 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
            <Icon className={`h-9 w-9 ${current?.tone ?? "text-amber-600"}`} aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className={`text-2xl font-semibold tracking-tight ${current?.tone ?? "text-amber-600"}`}>
              {current?.title ?? "Payment status pending"}
            </h1>
            <p className="text-sm leading-6 text-muted-foreground">
              {current?.message ?? "We’re waiting for the payment provider to send us an update. You can check again shortly."}
            </p>
          </div>

          {status === "REJECTED" && (
            <div className="w-full rounded-lg border border-red-200 bg-red-50 p-4 text-left text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
              <p className="font-medium">Reason given</p>
              <p className="mt-1">{reason || "The payment could not be verified."}</p>
            </div>
          )}

          {status !== "APPROVED" && status !== "REJECTED" && (
            <p className="text-sm text-muted-foreground">
              If there’s an issue or you haven’t received an update within a few hours, email{" "}
              <a className="font-medium text-primary underline underline-offset-4" href="mailto:payment@clario.pro.et">payment@clario.pro.et</a>.
            </p>
          )}
          {(status === "APPROVED" || status === "REJECTED") && (
            <p className="text-sm text-muted-foreground">
              Need help? Email <a className="font-medium text-primary underline underline-offset-4" href="mailto:payment@clario.pro.et">payment@clario.pro.et</a>.
            </p>
          )}

          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {paymentId && status !== "APPROVED" && (
              <Button type="button" variant="outline" onClick={refresh} disabled={isPending}>
                {isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Check payment status
              </Button>
            )}
            <Button asChild>
              <Link href={status === "APPROVED" ? "/dashboard" : "/courses"}>
                {status === "APPROVED" ? "Go to your courses" : "Browse courses"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
          {refreshMessage && <p className="text-xs text-muted-foreground" role="status">{refreshMessage}</p>}
        </CardContent>
      </Card>
    </main>
  );
}
