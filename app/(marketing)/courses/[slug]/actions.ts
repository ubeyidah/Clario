"use server";

import { requireUser } from "@/app/data/user/require-user";
import arcjet, { fixedWindow } from "@/lib/arcjet";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { txsure } from "@/lib/txsure";
import { ApiResponse } from "@/lib/types";
import { redirect } from "next/navigation";
import { TxsureError } from "@txsure/sdk";
import { request } from "@arcjet/next";

const aj = arcjet.withRule(
  fixedWindow({
    mode: "LIVE",
    window: "1m",
    max: 5,
  }),
);

export const enrollInCourseA = async (
  courseId: string,
): Promise<ApiResponse | void> => {
  const user = await requireUser();
  let checkoutUrl: string;
  try {
    const req = await request();
    const decision = await aj.protect(req, {
      fingerprint: user.id,
    });

    if (decision.isDenied()) {
      return { success: false, message: "You have been blocked" };
    }
    const course = await prisma.course.findUnique({
      where: {
        id: courseId,
      },
      select: {
        id: true,
        title: true,
        price: true,
        slug: true,
      },
    });
    if (!course) {
      return {
        message: "Course not found",
        success: false,
      };
    }
    let txsureCustomerId: string;
    const userWithTxsureCustomerId = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        txsureCustomerId: true,
      },
    });

    if (userWithTxsureCustomerId?.txsureCustomerId) {
      txsureCustomerId = userWithTxsureCustomerId.txsureCustomerId;
    } else {
      const customer = await txsure.customers.create({
        email: user.email,
        name: user.name,
        externalId: user.id,
      });

      txsureCustomerId = customer.id;

      await prisma.user.update({
        where: {
          id: user.id,
        },
        data: {
          txsureCustomerId: customer.id,
        },
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingEnrollment = await tx.enrollment.findUnique({
        where: {
          userId_courseId: {
            userId: user.id,
            courseId: courseId,
          },
        },
        select: {
          status: true,
          id: true,
        },
      });

      if (existingEnrollment?.status === "ACTIVE") {
        return {
          success: true,
          message: "You are already enrolled in this course.",
        };
      }

      let enrollment;
      if (existingEnrollment) {
        enrollment = await tx.enrollment.update({
          where: {
            id: existingEnrollment.id,
          },
          data: {
            amount: course.price,
            status: "PENDING",
          },
        });
      } else {
        enrollment = await tx.enrollment.create({
          data: {
            userId: user.id,
            courseId: course.id,
            amount: course.price,
            status: "PENDING",
          },
        });
      }

      const checkoutSession = await txsure.checkout.sessions.create({
        customer: txsureCustomerId,
        amount: course.price.toFixed(2),
        currency: "ETB",
        successUrl: `${env.BETTER_AUTH_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${env.BETTER_AUTH_URL}/payment/cancel`,
        metadata: {
          userId: user.id,
          courseId: course.id,
          enrollmentId: enrollment.id,
        },
      });

      await tx.enrollment.update({
        where: { id: enrollment.id },
        data: {
          txsurePaymentId: checkoutSession.id,
          txsureReference: checkoutSession.reference,
        },
      });

      return {
        enrollment: enrollment,
        checkoutUrl: checkoutSession.checkoutUrl,
      };
    });

    if ('success' in result && 'message' in result) {
      return result as ApiResponse;
    }

    checkoutUrl = result.checkoutUrl as string;
  } catch (error) {
    console.error("Enrollment error:", error);
    if (error instanceof TxsureError) {
      return {
        message: "Payment initialization failed. Please try again later.",
        success: false,
      };
    }
    return {
      message: "Internal server error",
      success: false,
    };
  }

  redirect(checkoutUrl);
};
