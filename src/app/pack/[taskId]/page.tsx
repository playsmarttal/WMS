import { Suspense } from "react";
import { ScreenGate } from "@/components/screen-gate";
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
      <ScreenGate screen="pack">
        <PackTaskClient taskId={taskId} />
      </ScreenGate>
    </Suspense>
  );
}
