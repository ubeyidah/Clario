-- DropIndex
DROP INDEX "Course_stripePriceId_key";

-- DropIndex
DROP INDEX "Course_stripeProductId_key";

-- DropIndex
DROP INDEX "user_stripeCustomerId_key";

-- AlterTable
ALTER TABLE "Course" DROP COLUMN "stripePriceId",
DROP COLUMN "stripeProductId";

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "bankCode" TEXT,
ADD COLUMN     "receiptUrl" TEXT,
ADD COLUMN     "transactionRef" TEXT,
ADD COLUMN     "txsurePaymentId" TEXT,
ADD COLUMN     "txsureReference" TEXT;

-- AlterTable
ALTER TABLE "user" DROP COLUMN "stripeCustomerId",
ADD COLUMN     "txsureCustomerId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_txsurePaymentId_key" ON "Enrollment"("txsurePaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "user_txsureCustomerId_key" ON "user"("txsureCustomerId");
