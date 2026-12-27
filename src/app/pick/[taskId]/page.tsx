import { Suspense } from "react";
import { ScreenGate } from "@/components/screen-gate";
import { WaitingNotice } from "@/components/waiting-notice";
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
        <main className="page">
          <WaitingNotice />
        </main>
      }
    >
      <ScreenGate screen="pick">
        <PickTaskClient taskId={taskId} />
      </ScreenGate>
    </Suspense>
  );
}
