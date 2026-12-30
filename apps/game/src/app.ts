import { PropsWithChildren, useEffect } from "react";
import { setupSystemBack } from "./services/platform-back";
import "./app.css";

export default function App({ children }: PropsWithChildren) {
  useEffect(() => {
    setupSystemBack();
  }, []);
  return children;
}
