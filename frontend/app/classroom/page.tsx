import { Suspense } from "react";
import type { Metadata } from "next";
import { ClassroomExperience } from "@/components/classroom/ClassroomExperience";

export const metadata: Metadata = {
  title: "OrthoScope Classroom",
  description:
    "Optional classroom tool for educators: six-digit join codes, anonymous student participation, existing quizzes, identification exercises and clinical cases, live competitions, adaptive practice and downloadable reports. No student accounts or personal data.",
  robots: { index: false, follow: true },
};

export default function ClassroomPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-2xl py-10 text-center text-[13px] text-muted">
          Loading OrthoScope Classroom…
        </p>
      }
    >
      <ClassroomExperience />
    </Suspense>
  );
}
