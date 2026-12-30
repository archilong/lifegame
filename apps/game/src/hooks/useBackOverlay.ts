import { useEffect, useRef } from "react";
import { backController } from "../services/navigation-service";

export function useBackOverlay(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    return backController.registerOverlay(() => closeRef.current());
  }, [open]);
}
