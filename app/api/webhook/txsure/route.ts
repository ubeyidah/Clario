import { txsure } from "@/lib/txsure";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import type { EnrollmentPaymentAttemptStatus as PaymentAttemptDbStatus } from "@/lib/generated/prisma/enums";
import { z } from "zod";

const paymentSchema = z
  .object({
    paymentId: z.string().optional(),
    id: z.string().optional(),
    reference: z.string().optional(),
    amount: z.string().optional(),
    currency: z.string().optional(),
    status: z.string().optional(),
    rejectionReason: z.string().nullable().optional(),
    bankCode: z.string().nullable().optional(),
    transactionRef: z.string().nullable().optional(),
    receiptUrl: z.string().nullable().optional(),
    metadata: z
      .object({
        enrollmentId: z.string().optional(),
        paymentAttemptId: z.string().optional(),
        userId: z.string().optional(),
        courseId: z.string().optional(),
      })
      .passthrough()
      .optional(),
    proof: z
      .object({
        bankCode: z.string().nullable().optional(),
        transactionRef: z.string().nullable().optional(),
        screenshotUrl: z.string().nullable().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()
  .refine((payment) => Boolean(payment.paymentId || payment.id), {
    message: "Payment webhook payload must include a payment ID",
  });

const wrappedPaymentSchema = z
  .object({ payment: paymentSchema })
  .passthrough();

function parsePayment(data: unknown): z.infer<typeof paymentSchema> {
  const wrappedPayment = wrappedPaymentSchema.safeParse(data);
  if (wrappedPayment.success) return wrappedPayment.data.payment;
  return paymentSchema.parse(data);
}

function getBankCode(payment: z.infer<typeof paymentSchema>) {
  return payment.bankCode ?? payment.proof?.bankCode ?? null;
}

function getTransactionRef(payment: z.infer<typeof paymentSchema>) {
  return payment.transactionRef ?? payment.proof?.transactionRef ?? null;
}

function getReceiptUrl(payment: z.infer<typeof paymentSchema>) {
  return payment.receiptUrl ?? payment.proof?.screenshotUrl ?? null;
}

type PaymentAttemptStatus =
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELED"
  | "EXPIRED";

async function updatePaymentAttempt(
  payment: z.infer<typeof paymentSchema>,
  status: PaymentAttemptStatus,
) {
  const attemptId = payment.metadata?.paymentAttemptId;
  if (!attemptId) return;

  const inProgressStatuses: PaymentAttemptDbStatus[] = [
    "CREATING",
    "AWAITING_PAYMENT",
    "SUBMITTED",
    "FAILED",
  ] as const;
  const allowedStatuses: PaymentAttemptDbStatus[] =
    status === "APPROVED"
      ? [
          ...inProgressStatuses,
          "APPROVED",
          "REJECTED",
          "CANCELED",
          "EXPIRED",
        ]
      : inProgressStatuses;

  await prisma.enrollmentPaymentAttempt.updateMany({
    where: { id: attemptId, status: { in: allowedStatuses } },
    data: {
      status,
      txsurePaymentId: payment.paymentId ?? payment.id,
      txsureReference: payment.reference ?? null,
      bankCode: getBankCode(payment),
      transactionRef: getTransactionRef(payment),
      receiptUrl: getReceiptUrl(payment),
      failureCode:
        status === "REJECTED"
          ? "PAYMENT_REJECTED"
          : status === "EXPIRED"
            ? "PAYMENT_EXPIRED"
            : null,
      failureReason:
        status === "REJECTED"
          ? payment.rejectionReason ?? "Payment was rejected."
          : status === "EXPIRED"
            ? "Checkout session expired."
            : null,
    },
  });
}

async function findEnrollmentId(payment: z.infer<typeof paymentSchema>) {
  if (payment.metadata?.enrollmentId) return payment.metadata.enrollmentId;

  const attemptId = payment.metadata?.paymentAttemptId;
  if (attemptId) {
    const attempt = await prisma.enrollmentPaymentAttempt.findUnique({
      where: { id: attemptId },
      select: { enrollmentId: true },
    });
    if (attempt) return attempt.enrollmentId;
  }

  const paymentId = payment.paymentId ?? payment.id;
  if (!paymentId) return undefined;

  const enrollment = await prisma.enrollment.findUnique({
    where: { txsurePaymentId: paymentId },
    select: { id: true },
  });
  return enrollment?.id;
}

async function updateEnrollmentPaymentStatus(
  payment: z.infer<typeof paymentSchema>,
  status: "ACTIVE" | "CANCELED",
) {
  const enrollmentId = await findEnrollmentId(payment);
  if (!enrollmentId) {
    if (status === "ACTIVE") {
      throw new Error(
        `Enrollment not found for payment: ${payment.paymentId ?? payment.id}`,
      );
    }
    return;
  }

  if (status === "ACTIVE") {
    await prisma.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status,
        bankCode: getBankCode(payment),
        transactionRef: getTransactionRef(payment),
        receiptUrl: getReceiptUrl(payment),
      },
    });
    return;
  }

  await prisma.enrollment.updateMany({
    where: { id: enrollmentId, status: { not: "ACTIVE" } },
    data: { status },
  });
}

async function handleClosedPayment(
  eventData: unknown,
  status: "REJECTED" | "CANCELED" | "EXPIRED",
) {
  const payment = parsePayment(eventData);
  await updatePaymentAttempt(payment, status);
  await updateEnrollmentPaymentStatus(payment, "CANCELED");
}

const webhookHandler = txsure.webhooks.createHandler({
  secret: env.TXSURE_WEBHOOK_SECRET,

  "payment.submitted": async (event) => {
    const payment = parsePayment(event.data);
    await updatePaymentAttempt(payment, "SUBMITTED");
    const enrollmentId = await findEnrollmentId(payment);

    if (enrollmentId) {
      await prisma.enrollment.update({
        where: { id: enrollmentId },
        data: {
          bankCode: getBankCode(payment),
          transactionRef: getTransactionRef(payment),
          receiptUrl: getReceiptUrl(payment),
        },
      });
    }
  },

  "payment.approved": async (event) => {
    const payment = parsePayment(event.data);
    await updatePaymentAttempt(payment, "APPROVED");
    await updateEnrollmentPaymentStatus(payment, "ACTIVE");
  },

  "payment.rejected": async (event) => {
    await handleClosedPayment(event.data, "REJECTED");
  },

  "payment.canceled": async (event) => {
    await handleClosedPayment(event.data, "CANCELED");
  },

  "payment.expired": async (event) => {
    await handleClosedPayment(event.data, "EXPIRED");
  },

  onError: (err) => {
    console.error("[TxSure Webhook Error]", err.message);
  },
});

export const POST = webhookHandler.fetch;
