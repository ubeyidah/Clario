import { txsure } from "@/lib/txsure";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

interface PaymentWebhookPayload {
  paymentId?: string;
  id?: string;
  reference?: string;
  amount?: string;
  currency?: string;
  status?: string;
  bankCode?: string | null;
  transactionRef?: string | null;
  receiptUrl?: string | null;
  metadata?: {
    enrollmentId?: string;
    userId?: string;
    courseId?: string;
    [key: string]: string | undefined;
  };
}

const webhookHandler = txsure.webhooks.createHandler({
  secret: env.TXSURE_WEBHOOK_SECRET,

  "payment.submitted": async (event) => {
    const payment = event.data as PaymentWebhookPayload;
    const enrollmentId = payment.metadata?.enrollmentId;

    if (enrollmentId) {
      await prisma.enrollment.update({
        where: { id: enrollmentId },
        data: {
          bankCode: payment.bankCode ?? null,
          transactionRef: payment.transactionRef ?? null,
          receiptUrl: payment.receiptUrl ?? null,
        },
      });
    }
  },

  "payment.approved": async (event) => {
    const payment = event.data as PaymentWebhookPayload;
    const paymentId = payment.paymentId || payment.id;
    const enrollmentId = payment.metadata?.enrollmentId;

    if (!enrollmentId) {
      if (paymentId) {
        const enrollmentByPaymentId = await prisma.enrollment.findUnique({
          where: { txsurePaymentId: paymentId },
        });
        if (enrollmentByPaymentId) {
          await prisma.enrollment.update({
            where: { id: enrollmentByPaymentId.id },
            data: {
              status: "ACTIVE",
              bankCode: payment.bankCode ?? enrollmentByPaymentId.bankCode,
              transactionRef:
                payment.transactionRef ?? enrollmentByPaymentId.transactionRef,
              receiptUrl: payment.receiptUrl ?? enrollmentByPaymentId.receiptUrl,
            },
          });
          return;
        }
      }
      throw new Error(`Enrollment not found for payment: ${paymentId}`);
    }

    await prisma.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: "ACTIVE",
        bankCode: payment.bankCode ?? null,
        transactionRef: payment.transactionRef ?? null,
        receiptUrl: payment.receiptUrl ?? null,
      },
    });
  },

  "payment.rejected": async (event) => {
    const payment = event.data as PaymentWebhookPayload;
    const enrollmentId = payment.metadata?.enrollmentId;

    if (enrollmentId) {
      await prisma.enrollment.update({
        where: { id: enrollmentId },
        data: {
          status: "CANCELED",
        },
      });
    }
  },

  "payment.canceled": async (event) => {
    const payment = event.data as PaymentWebhookPayload;
    const enrollmentId = payment.metadata?.enrollmentId;

    if (enrollmentId) {
      await prisma.enrollment.update({
        where: { id: enrollmentId },
        data: {
          status: "CANCELED",
        },
      });
    }
  },

  onError: (err) => {
    console.error("[TxSure Webhook Error]", err.message);
  },
});

export const POST = webhookHandler.fetch;
