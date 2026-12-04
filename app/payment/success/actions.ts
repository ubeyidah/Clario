"use server";

import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { txsure } from "@/lib/txsure";
import { z } from "zod";

const paymentIdSchema = z.string().min(1).max(200);
const statusMap = {
  created: "AWAITING_PAYMENT",
  awaiting_submission: "AWAITING_PAYMENT",
  submitted: "SUBMITTED",
  approved: "APPROVED",
  rejected: "REJECTED",
  canceled: "CANCELED",
  expired: "EXPIRED",
} as const;

export async function refreshPaymentStatus(input: string) {
  const parsed = paymentIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Payment session not found." };

  const user = await requireUser();
  const paymentId = parsed.data;
  const attempt = await prisma.enrollmentPaymentAttempt.findFirst({
    where: { txsurePaymentId: paymentId, enrollment: { userId: user.id } },
    select: { id: true, enrollmentId: true, status: true },
  });
  const legacyEnrollment = attempt
    ? null
    : await prisma.enrollment.findFirst({
        where: { txsurePaymentId: paymentId, userId: user.id },
        select: { id: true, status: true },
      });

  if (!attempt && !legacyEnrollment) {
    return { ok: false as const, message: "We couldn't find this payment." };
  }

  try {
    const payment = await txsure.checkout.sessions.retrieve(paymentId);
    const status = statusMap[payment.status];
    const reason = payment.rejectionReason ?? null;

    if (attempt) {
      await prisma.$transaction(async (tx) => {
        await tx.enrollmentPaymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status,
            txsureReference: payment.reference,
            bankCode: payment.bankCode ?? null,
            transactionRef: payment.transactionRef ?? null,
            receiptUrl: payment.receiptUrl ?? payment.screenshotUrl ?? null,
            failureCode: status === "REJECTED" ? "PAYMENT_REJECTED" : status === "EXPIRED" ? "PAYMENT_EXPIRED" : null,
            failureReason: status === "REJECTED" ? reason ?? "Payment was rejected." : status === "EXPIRED" ? "Checkout session expired." : null,
          },
        });

        if (status === "APPROVED") {
          await tx.enrollment.update({ where: { id: attempt.enrollmentId }, data: { status: "ACTIVE" } });
        } else if (["REJECTED", "CANCELED", "EXPIRED"].includes(status)) {
          await tx.enrollment.updateMany({
            where: { id: attempt.enrollmentId, status: { not: "ACTIVE" } },
            data: { status: "CANCELED" },
          });
        }
      });
    } else if (legacyEnrollment) {
      if (status === "APPROVED") {
        await prisma.enrollment.update({ where: { id: legacyEnrollment.id }, data: { status: "ACTIVE" } });
      } else if (["REJECTED", "CANCELED", "EXPIRED"].includes(status)) {
        await prisma.enrollment.updateMany({
          where: { id: legacyEnrollment.id, status: { not: "ACTIVE" } },
          data: { status: "CANCELED" },
        });
      }
    }

    return { ok: true as const, status, reason };
  } catch (error) {
    console.error("[Payment status refresh]", error);
    return {
      ok: false as const,
      message: "We couldn't check the payment right now. Please try again shortly.",
    };
  }
}
