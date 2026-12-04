import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../lib/generated/prisma/client";

type SeedCourse = {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  category: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  duration: number;
  price: number;
  status: "Published" | "Draft";
  chapters: {
    title: string;
    lessons: { title: string; description: string }[];
  }[];
};

const courses = [
  {
    slug: "javascript-foundations",
    title: "JavaScript Foundations",
    shortDescription: "Learn the core building blocks of modern JavaScript.",
    description:
      "A practical introduction to JavaScript covering values, control flow, functions, and working with browser data.",
    category: "Development",
    level: "Beginner",
    duration: 4,
    price: 900,
    status: "Published",
    chapters: [
      {
        title: "Getting Started",
        lessons: [
          {
            title: "How JavaScript Runs",
            description: "Understand the browser runtime and your first script.",
          },
          {
            title: "Values and Variables",
            description: "Work with strings, numbers, booleans, let, and const.",
          },
        ],
      },
      {
        title: "Program Flow",
        lessons: [
          {
            title: "Conditions and Comparisons",
            description: "Choose a path with comparisons and conditional statements.",
          },
          {
            title: "Loops and Collections",
            description: "Repeat work and organize related values in arrays.",
          },
        ],
      },
      {
        title: "Reusable Code",
        lessons: [
          {
            title: "Writing Functions",
            description: "Build small functions with clear inputs and outputs.",
          },
          {
            title: "Objects and JSON",
            description: "Represent structured data and read JSON objects.",
          },
        ],
      },
    ],
  },
  {
    slug: "ui-ux-design-principles",
    title: "UI/UX Design Principles",
    shortDescription: "Plan clear, accessible interfaces around user needs.",
    description:
      "Learn a repeatable design process: understand users, organize content, sketch flows, and improve screens with feedback.",
    category: "Design",
    level: "Beginner",
    duration: 5,
    price: 1100,
    status: "Published",
    chapters: [
      {
        title: "Understand the User",
        lessons: [
          {
            title: "Goals and User Needs",
            description: "Turn a broad problem into a clear user goal.",
          },
          {
            title: "Simple User Interviews",
            description: "Ask focused questions and capture useful observations.",
          },
        ],
      },
      {
        title: "Structure the Experience",
        lessons: [
          {
            title: "Information Architecture",
            description: "Group and label content so people can find it.",
          },
          {
            title: "Sketching User Flows",
            description: "Map the steps between a user's goal and completion.",
          },
        ],
      },
      {
        title: "Design and Improve",
        lessons: [
          {
            title: "Visual Hierarchy",
            description: "Use spacing, size, and contrast to guide attention.",
          },
          {
            title: "Usability Review",
            description: "Find friction and make a focused design improvement.",
          },
        ],
      },
    ],
  },
  {
    slug: "data-analysis-with-spreadsheets",
    title: "Data Analysis with Spreadsheets",
    shortDescription: "Turn everyday datasets into useful decisions.",
    description:
      "Practice cleaning, summarizing, and explaining data with spreadsheet formulas, pivot tables, and simple charts.",
    category: "Data",
    level: "Beginner",
    duration: 3.5,
    price: 1000,
    status: "Published",
    chapters: [
      {
        title: "Prepare the Data",
        lessons: [
          {
            title: "Rows, Columns, and Data Types",
            description: "Spot common structure and consistency issues.",
          },
          {
            title: "Cleaning a Dataset",
            description: "Handle blanks, duplicates, and inconsistent labels.",
          },
        ],
      },
      {
        title: "Summarize and Explore",
        lessons: [
          {
            title: "Useful Spreadsheet Formulas",
            description: "Calculate totals, counts, and conditional summaries.",
          },
          {
            title: "Pivot Tables",
            description: "Compare groups and answer questions with summaries.",
          },
        ],
      },
      {
        title: "Share the Finding",
        lessons: [
          {
            title: "Choosing a Chart",
            description: "Match a chart to the comparison or trend you need to show.",
          },
          {
            title: "Writing a Short Data Story",
            description: "Present the finding, evidence, and next action clearly.",
          },
        ],
      },
    ],
  },
  {
    slug: "typescript-deep-dive",
    title: "TypeScript Deep Dive",
    shortDescription: "A draft course for building safer application code.",
    description:
      "A work-in-progress course on modeling data, narrowing types, and designing reliable APIs.",
    category: "Development",
    level: "Intermediate",
    duration: 6,
    price: 1400,
    status: "Draft",
    chapters: [
      {
        title: "Modeling Data",
        lessons: [
          {
            title: "Unions and Discriminants",
            description: "Represent alternatives explicitly with discriminated unions.",
          },
          {
            title: "Parsing External Data",
            description: "Validate unknown input before using it in application logic.",
          },
        ],
      },
    ],
  },
] satisfies SeedCourse[];

function toEditorDescription(text: string) {
  return JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text }],
      },
    ],
  });
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be set before running the local seed.");
}

const databaseHost = new URL(databaseUrl).hostname;
const localHosts = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"]);

if (!localHosts.has(databaseHost)) {
  throw new Error(
    `Refusing to seed non-local database host "${databaseHost}". Use a local Docker database.`,
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function ensureSeedUser(
  transaction: Prisma.TransactionClient,
  input: { id: string; email: string; name: string; role: "admin" | null },
  createdPasswords: { email: string; password: string; role: string }[],
) {
  const user = await transaction.user.upsert({
    where: { email: input.email },
    create: {
      id: input.id,
      email: input.email,
      name: input.name,
      emailVerified: true,
      role: input.role,
    },
    update: {
      name: input.name,
      emailVerified: true,
      role: input.role,
      banned: false,
      banReason: null,
      banExpires: null,
    },
  });

  const credential = await transaction.account.findFirst({
    where: { userId: user.id, providerId: "credential" },
    select: { id: true, password: true },
  });

  if (!credential || !credential.password) {
    const password = randomBytes(24).toString("base64url");
    const hashedPassword = await hashPassword(password);

    if (credential) {
      await transaction.account.update({
        where: { id: credential.id },
        data: { password: hashedPassword },
      });
    } else {
      await transaction.account.create({
        data: {
          id: `${input.id}-credential`,
          accountId: user.id,
          providerId: "credential",
          password: hashedPassword,
          userId: user.id,
        },
      });
    }

    createdPasswords.push({ email: user.email, password, role: input.role ?? "student" });
  }

  return user;
}

async function main() {
  const createdPasswords: { email: string; password: string; role: string }[] = [];

  await prisma.$transaction(async (transaction) => {
    const admin = await ensureSeedUser(
      transaction,
      {
        id: "clario-seed-admin",
        email: "admin@clario.local",
        name: "Clario Local Admin",
        role: "admin",
      },
      createdPasswords,
    );
    const student = await ensureSeedUser(
      transaction,
      {
        id: "clario-seed-student",
        email: "student@clario.local",
        name: "Clario Demo Student",
        role: null,
      },
      createdPasswords,
    );

    for (const [courseIndex, courseSeed] of courses.entries()) {
      const course = await transaction.course.upsert({
        where: { slug: courseSeed.slug },
        create: {
          title: courseSeed.title,
          shortDescription: courseSeed.shortDescription,
          description: toEditorDescription(courseSeed.description),
          category: courseSeed.category,
          level: courseSeed.level,
          duration: courseSeed.duration,
          price: courseSeed.price,
          status: courseSeed.status,
          fileKey: "",
          slug: courseSeed.slug,
          userId: admin.id,
        },
        update: {
          title: courseSeed.title,
          shortDescription: courseSeed.shortDescription,
          description: toEditorDescription(courseSeed.description),
          category: courseSeed.category,
          level: courseSeed.level,
          duration: courseSeed.duration,
          price: courseSeed.price,
          status: courseSeed.status,
          fileKey: "",
          userId: admin.id,
        },
      });

      for (const [chapterIndex, chapterSeed] of courseSeed.chapters.entries()) {
        const chapterId = `seed-${courseSeed.slug}-chapter-${chapterIndex + 1}`;
        const chapter = await transaction.chapter.upsert({
          where: { id: chapterId },
          create: {
            id: chapterId,
            title: chapterSeed.title,
            position: chapterIndex + 1,
            courseId: course.id,
          },
          update: {
            title: chapterSeed.title,
            position: chapterIndex + 1,
            courseId: course.id,
          },
        });

        for (const [lessonIndex, lessonSeed] of chapterSeed.lessons.entries()) {
          const lessonId = `seed-${courseSeed.slug}-lesson-${chapterIndex + 1}-${lessonIndex + 1}`;
          await transaction.lesson.upsert({
            where: { id: lessonId },
            create: {
              id: lessonId,
              title: lessonSeed.title,
              description: lessonSeed.description,
              position: lessonIndex + 1,
              chapterId: chapter.id,
              videoFileKey: null,
              thumbnailFileKey: null,
            },
            update: {
              title: lessonSeed.title,
              description: lessonSeed.description,
              position: lessonIndex + 1,
              chapterId: chapter.id,
              videoFileKey: null,
              thumbnailFileKey: null,
            },
          });
        }
      }

      if (courseIndex < 2) {
        await transaction.enrollment.upsert({
          where: {
            userId_courseId: { userId: student.id, courseId: course.id },
          },
          create: {
            userId: student.id,
            courseId: course.id,
            amount: course.price,
            status: courseIndex === 0 ? "ACTIVE" : "PENDING",
          },
          update: {
            amount: course.price,
            status: courseIndex === 0 ? "ACTIVE" : "PENDING",
          },
        });
      }
    }

    const firstLesson = await transaction.lesson.findUnique({
      where: { id: "seed-javascript-foundations-lesson-1-1" },
      select: { id: true },
    });

    if (firstLesson) {
      await transaction.lessonProgress.upsert({
        where: {
          userId_lessonId: { userId: student.id, lessonId: firstLesson.id },
        },
        create: {
          userId: student.id,
          lessonId: firstLesson.id,
          completed: true,
          completedAt: new Date("2026-01-15T12:00:00.000Z"),
        },
        update: {
          completed: true,
          completedAt: new Date("2026-01-15T12:00:00.000Z"),
        },
      });
    }
  });

  const courseSlugs = courses.map((course) => course.slug);
  const [courseCount, chapterCount, lessonCount, enrollmentCount, progressCount] =
    await Promise.all([
      prisma.course.count({ where: { slug: { in: courseSlugs } } }),
      prisma.chapter.count({ where: { course: { slug: { in: courseSlugs } } } }),
      prisma.lesson.count({
        where: { chapter: { course: { slug: { in: courseSlugs } } } },
      }),
      prisma.enrollment.count({
        where: {
          user: { email: "student@clario.local" },
          course: { slug: { in: courseSlugs } },
        },
      }),
      prisma.lessonProgress.count({
        where: {
          user: { email: "student@clario.local" },
          lesson: { chapter: { course: { slug: { in: courseSlugs } } } },
        },
      }),
    ]);
  console.info(
    `Local seed ready: ${courseCount} courses, ${chapterCount} chapters, ${lessonCount} lessons, ${enrollmentCount} enrollments, ${progressCount} completed lessons.`,
  );

  if (createdPasswords.length > 0) {
    console.info("New local sign-in credentials (save these; passwords are not reset on reruns):");
    for (const account of createdPasswords) {
      console.info(`${account.role}: ${account.email} / ${account.password}`);
    }
  } else {
    console.info("Seed accounts already had passwords; existing credentials were left unchanged.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("Local database seed failed.");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
