/**
 * Loads the join sheet when it is opened. Not React.lazy: a phone that is
 * offline cannot fetch the sheet's code, and a failed lazy load takes the whole
 * app down with it. Here it becomes one sentence and the next tap tries again.
 */

import { useEffect, useState, type ComponentType } from "react";
import type { JoinSheetProps } from "./JoinSheet";
import { WHY_NOTE } from "./model";

export function JoinSheetLoader(props: JoinSheetProps) {
  const [Loaded, setLoaded] = useState<ComponentType<JoinSheetProps> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import("./JoinSheet").then(
      (module) => live && setLoaded(() => module.default),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (Loaded !== null) return <Loaded {...props} />;
  if (!failed) return null;
  return (
    <p className="cls-note" role="alert">
      {navigator.onLine ? WHY_NOTE.failed : WHY_NOTE.offline}{" "}
      <button type="button" className="cls-link" onClick={props.onClose}>Okay</button>
    </p>
  );
}
