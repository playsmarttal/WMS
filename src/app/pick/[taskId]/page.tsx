import { Suspense } from "react";
import { PickTaskClient } from "./pick-task-client";

export const instant = false;

export default async function PickTaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
          <p className="text-zinc-500">טוען…</p>
        </main>
      }
    >
      <PickTaskClient taskId={taskId} />
    </Suspense>
  );
}
