CREATE TYPE "EnrollmentPaymentAttemptStatus" AS ENUM (
  'CREATING',
  'AWAITING_PAYMENT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'CANCELED',
  'EXPIRED',
  'FAILED'
);

CREATE TABLE "EnrollmentPaymentAttempt" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "status" "EnrollmentPaymentAttemptStatus" NOT NULL DEFAULT 'CREATING',
  "txsurePaymentId" TEXT,
  "txsureReference" TEXT,
  "bankCode" TEXT,
  "transactionRef" TEXT,
  "receiptUrl" TEXT,
  "failureCode" TEXT,
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EnrollmentPaymentAttempt_pkey" PRIMARY KEY ("id")
);

INSERT INTO "EnrollmentPaymentAttempt" (
  "id",
  "enrollmentId",
  "amount",
  "status",
  "txsurePaymentId",
  "txsureReference",
  "bankCode",
  "transactionRef",
  "receiptUrl",
  "createdAt",
  "updatedAt"
)
SELECT
  'legacy_' || enrollment."id",
  enrollment."id",
  enrollment."amount",
  CASE enrollment."status"
    WHEN 'ACTIVE' THEN 'APPROVED'::"EnrollmentPaymentAttemptStatus"
    WHEN 'CANCELED' THEN 'CANCELED'::"EnrollmentPaymentAttemptStatus"
    ELSE 'AWAITING_PAYMENT'::"EnrollmentPaymentAttemptStatus"
  END,
  enrollment."txsurePaymentId",
  enrollment."txsureReference",
  enrollment."bankCode",
  enrollment."transactionRef",
  enrollment."receiptUrl",
  enrollment."createdAt",
  enrollment."updatedAt"
FROM "Enrollment" AS enrollment
WHERE enrollment."txsurePaymentId" IS NOT NULL;

CREATE UNIQUE INDEX "EnrollmentPaymentAttempt_txsurePaymentId_key"
  ON "EnrollmentPaymentAttempt"("txsurePaymentId");

CREATE INDEX "EnrollmentPaymentAttempt_enrollmentId_createdAt_idx"
  ON "EnrollmentPaymentAttempt"("enrollmentId", "createdAt");

ALTER TABLE "EnrollmentPaymentAttempt"
  ADD CONSTRAINT "EnrollmentPaymentAttempt_enrollmentId_fkey"
  FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
