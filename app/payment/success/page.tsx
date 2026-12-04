import { requireUser } from "@/app/data/user/require-user";
import { PaymentStatusCard } from "@/app/payment/success/payment-status-card";
import { prisma } from "@/lib/db";

type SuccessPageProps = {
  searchParams: Promise<{ session_id?: string }>;
};

export default async function PaymentSuccess({ searchParams }: SuccessPageProps) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const paymentId = params.session_id?.slice(0, 200) ?? null;

  if (!paymentId) {
    return <PaymentStatusCard paymentId={null} initialStatus={null} initialReason={null} />;
  }

  const attempt = await prisma.enrollmentPaymentAttempt.findFirst({
    where: {
      txsurePaymentId: paymentId,
      enrollment: { userId: user.id },
    },
    select: { status: true, failureReason: true },
  });

  const legacyEnrollment = attempt
    ? null
    : await prisma.enrollment.findFirst({
        where: { txsurePaymentId: paymentId, userId: user.id },
        select: { status: true },
      });

  return (
    <PaymentStatusCard
      paymentId={paymentId}
      initialStatus={attempt?.status ?? (
        legacyEnrollment?.status === "ACTIVE"
          ? "APPROVED"
          : legacyEnrollment?.status === "CANCELED"
            ? "CANCELED"
            : legacyEnrollment?.status === "PENDING"
              ? "AWAITING_PAYMENT"
              : null
      )}
      initialReason={attempt?.failureReason ?? null}
    />
  );
}
