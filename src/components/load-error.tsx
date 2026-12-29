import { Banner, Button } from "@/components/ui";
import { he } from "@/i18n/he";

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Banner tone="danger">
      <p>{message}</p>
      <Button tone="secondary" className="mt-3" onClick={onRetry}>
        {he.period.retry}
      </Button>
    </Banner>
  );
}
