import { Suspense } from "react";
import AssignmentSheet from "./AssignmentSheet";

export default function AssignmentPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-2xl py-10 text-center text-[13px] text-muted">Preparing the activity sheet…</p>}>
      <AssignmentSheet />
    </Suspense>
  );
}
