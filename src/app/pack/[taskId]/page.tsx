import { Suspense } from "react";
import { WaitingNotice } from "@/components/waiting-notice";
import { PackTaskClient } from "./pack-task-client";

export const instant = false;

export default async function PackTaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
          <WaitingNotice />
        </main>
      }
    >
      <PackTaskClient taskId={taskId} />
    </Suspense>
  );
}
